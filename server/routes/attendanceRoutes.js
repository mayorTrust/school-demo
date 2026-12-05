import express from 'express';
import { AcademicSession, Attendance, Parent, Student, Term } from '../models/index.js';
import { authenticate, authorize, canTeacherAccess, resolveParentStudentId } from '../middleware/auth.js';
import { calculateAttendanceSummary } from '../services/gradingService.js';
import { notifyUsers } from '../services/notificationService.js';
import { logAudit } from '../services/auditService.js';

const router = express.Router();

// Student views own attendance; Teacher/Admin views filtered class attendance
router.get('/', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found' });
      const query = { studentId: req.studentProfile._id };
      if (req.query.sessionId) query.sessionId = req.query.sessionId;
      if (req.query.termId) query.termId = req.query.termId;

      const records = await Attendance.find(query)
        .populate('subjectId', 'name code')
        .sort({ date: -1 })
        .lean();
      const summary = await calculateAttendanceSummary(
        req.studentProfile._id,
        req.query.sessionId || req.studentProfile.sessionId,
        req.query.termId || req.studentProfile.currentTermId
      );
      return res.json({ records, summary });
    }

    if (req.user.role === 'parent') {
      const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
      if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
      if (!resolved.studentId) {
        return res.json({
          records: [],
          summary: { totalDays: 0, present: 0, absent: 0, late: 0, excused: 0, percentage: 100 },
        });
      }
      const ward = await Student.findById(resolved.studentId).lean();
      if (!ward) return res.status(404).json({ error: 'Linked student not found' });

      const query = { studentId: ward._id };
      if (req.query.sessionId) query.sessionId = req.query.sessionId;
      if (req.query.termId) query.termId = req.query.termId;

      const records = await Attendance.find(query)
        .populate('subjectId', 'name code')
        .sort({ date: -1 })
        .lean();
      const summary = await calculateAttendanceSummary(
        ward._id,
        req.query.sessionId || ward.sessionId,
        req.query.termId || ward.currentTermId
      );
      return res.json({ records, summary });
    }

    const query = {};
    if (req.query.classId) query.classId = req.query.classId;
    if (req.query.armId) query.armId = req.query.armId;
    if (req.query.date) query.date = req.query.date;
    if (req.query.termId) query.termId = req.query.termId;
    if (req.query.sessionId) query.sessionId = req.query.sessionId;
    if (req.query.studentId) query.studentId = req.query.studentId;

    if (req.user.role === 'teacher') {
      const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
      if (query.classId && !allowedClasses.includes(String(query.classId))) {
        return res.status(403).json({ error: 'Not authorized for this class attendance' });
      }
      if (!query.classId) query.classId = { $in: allowedClasses };
    }

    const records = await Attendance.find(query)
      .populate('studentId', 'fullName studentId classId armId')
      .populate('classId', 'name')
      .populate('armId', 'name')
      .sort({ date: -1 })
      .lean();

    res.json({ records });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Analytics & low attendance report (Admin / Teacher)
router.get('/summary', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const classQuery = { status: 'active' };
    if (req.query.classId) classQuery.classId = req.query.classId;
    if (req.user.role === 'teacher') {
      const allowed = (req.teacherProfile?.assignedClasses || []).map(String);
      if (classQuery.classId && !allowed.includes(String(classQuery.classId))) {
        return res.status(403).json({ error: 'Not authorized for this class' });
      }
      if (!classQuery.classId) classQuery.classId = { $in: allowed };
    }

    const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = await Term.findOne({ isCurrent: true }).lean();
    const sessionId = req.query.sessionId || currentSession?._id;
    const termId = req.query.termId || currentTerm?._id;

    const students = await Student.find(classQuery)
      .populate('classId', 'name')
      .populate('armId', 'name')
      .sort({ fullName: 1 })
      .lean();

    const summaries = await Promise.all(
      students.map(async (s) => {
        const stats = await calculateAttendanceSummary(s._id, sessionId, termId);
        return {
          studentId: s._id,
          studentCode: s.studentId,
          fullName: s.fullName,
          className: s.classId?.name || '',
          armName: s.armId?.name || '',
          ...stats,
          lowAttendance: stats.totalDays > 0 && stats.percentage < 80,
        };
      })
    );

    res.json({ summaries });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark / save daily class attendance register
router.post('/mark', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const { classId, armId, subjectId, date, entries } = req.body;
    if (!classId || !date || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'Class, date, and attendance entries are required.' });
    }

    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId })) {
      return res.status(403).json({ error: 'You are not assigned to take attendance for this class.' });
    }

    const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = await Term.findOne({ isCurrent: true }).lean();

    const saved = [];
    const notifyLowOrAbsent = [];

    for (const entry of entries) {
      if (!entry.studentId || !['present', 'absent', 'late', 'excused'].includes(entry.status)) continue;
      const filter = {
        studentId: entry.studentId,
        classId,
        date: String(date),
        subjectId: subjectId || null,
      };
      const existing = await Attendance.findOne(filter).lean();

      const editEntry = existing
        ? {
            previousStatus: existing.status,
            newStatus: entry.status,
            editedBy: req.user.fullName,
            editedAt: new Date().toISOString(),
            reason: entry.remark || 'Register update',
          }
        : null;

      const doc = await Attendance.findOneAndUpdate(
        filter,
        {
          $set: {
            studentId: entry.studentId,
            classId,
            armId: armId || null,
            subjectId: subjectId || null,
            sessionId: currentSession?._id,
            termId: currentTerm?._id,
            date: String(date),
            status: entry.status,
            remark: entry.remark || '',
            recordedBy: req.user._id,
            editHistory: editEntry ? [...(existing.editHistory || []), editEntry] : existing?.editHistory || [],
          },
        },
        { upsert: true, new: true }
      );
      saved.push(doc);

      if (entry.status === 'absent' || entry.status === 'late') {
        notifyLowOrAbsent.push({ studentId: entry.studentId, status: entry.status });
      }
    }

    if (notifyLowOrAbsent.length > 0) {
      const stuDocs = await Student.find({
        _id: { $in: notifyLowOrAbsent.map((n) => n.studentId) },
      }).lean();
      for (const s of stuDocs) {
        const match = notifyLowOrAbsent.find((n) => String(n.studentId) === String(s._id));
        if (s.userId && match) {
          await notifyUsers({
            userIds: [s.userId],
            title: `Attendance Notice (${date})`,
            message: `Your attendance for ${date} was recorded as ${match.status}.`,
            type: 'attendance',
            link: '/portal/student/attendance',
          });
        }
        if (match) {
          const linkedParents = await Parent.find({ children: s._id, isActive: true }).lean();
          if (linkedParents.length > 0) {
            await notifyUsers({
              userIds: linkedParents.map((p) => p.userId),
              title: `Ward Attendance Alert (${s.fullName})`,
              message: `${s.fullName} was marked ${match.status} on ${date}.`,
              type: 'attendance',
              link: '/portal/parent/attendance',
            });
          }
        }
      }
    }

    await logAudit({
      user: req.user,
      action: 'MARK_ATTENDANCE',
      resource: 'Attendance',
      resourceId: classId,
      details: `Recorded ${saved.length} entries for ${date}`,
      req,
    });

    res.json({ count: saved.length, records: saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Authorized correction of a single attendance record
router.put('/:id', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const existing = await Attendance.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Attendance record not found' });

    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId: existing.classId })) {
      return res.status(403).json({ error: 'Not authorized to edit this attendance record' });
    }

    const { status, remark, reason } = req.body;
    if (!['present', 'absent', 'late', 'excused'].includes(status)) {
      return res.status(400).json({ error: 'Invalid attendance status' });
    }

    const historyEntry = {
      previousStatus: existing.status,
      newStatus: status,
      editedBy: req.user.fullName,
      editedAt: new Date().toISOString(),
      reason: reason || remark || 'Authorized attendance correction',
    };

    const updated = await Attendance.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status,
          remark: remark ?? existing.remark,
          editHistory: [...(existing.editHistory || []), historyEntry],
        },
      },
      { new: true }
    );

    await logAudit({
      user: req.user,
      action: 'CORRECT_ATTENDANCE',
      resource: 'Attendance',
      resourceId: existing._id,
      details: `${existing.status} -> ${status} (${historyEntry.reason})`,
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
