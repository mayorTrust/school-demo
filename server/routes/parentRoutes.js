import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  Announcement,
  Assignment,
  AssignmentSubmission,
  Attendance,
  Examination,
  ExaminationAttempt,
  Notification,
  Parent,
  ReportCard,
  Result,
  Student,
  Subject,
  User,
} from '../models/index.js';
import { authenticate, authorize, resolveParentStudentId } from '../middleware/auth.js';
import { calculateAttendanceSummary } from '../services/gradingService.js';
import { logAudit } from '../services/auditService.js';

const router = express.Router();

// Parent dashboard for active linked ward
router.get('/dashboard', authenticate, authorize('parent'), async (req, res) => {
  try {
    if (!req.parentProfile) {
      return res.status(404).json({ error: 'Parent profile not found' });
    }

    const childIds = req.parentProfile.children || [];
    const hydratedChildren =
      childIds.length > 0
        ? await Student.find({ _id: { $in: childIds } })
            .populate('classId', 'name level')
            .populate('armId', 'name')
            .populate('sessionId', 'name')
            .populate('currentTermId', 'name nextResumptionDate')
            .sort({ fullName: 1 })
            .lean()
        : [];

    const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
    if (resolved.error) {
      return res.status(resolved.errorStatus).json({ error: resolved.error });
    }

    const activeChild =
      hydratedChildren.find((c) => String(c._id) === String(resolved.studentId)) || hydratedChildren[0] || null;

    if (!activeChild) {
      const [announcements, notifications] = await Promise.all([
        Announcement.find({ $or: [{ targetRole: 'all' }, { targetRole: 'parent' }] })
          .sort({ isPinned: -1, createdAt: -1 })
          .limit(6)
          .lean(),
        Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(8).lean(),
      ]);
      return res.json({
        parent: req.parentProfile,
        children: [],
        activeChild: null,
        attendanceSummary: { totalDays: 0, present: 0, absent: 0, late: 0, excused: 0, percentage: 100 },
        recentAttendance: [],
        averageScore: 0,
        recentResults: [],
        latestReportCard: null,
        assignments: [],
        pendingAssignmentsCount: 0,
        subjects: [],
        upcomingExams: [],
        announcements,
        notifications,
      });
    }

    const classId = activeChild.classId?._id || activeChild.classId;
    const sessionId = activeChild.sessionId?._id || activeChild.sessionId;
    const termId = activeChild.currentTermId?._id || activeChild.currentTermId;

    const [
      attendanceSummary,
      recentAttendance,
      results,
      latestReportCard,
      assignments,
      submissions,
      subjects,
      exams,
      attempts,
      allAnnouncements,
      notifications,
    ] = await Promise.all([
      calculateAttendanceSummary(activeChild._id, sessionId, termId),
      Attendance.find({ studentId: activeChild._id }).sort({ date: -1 }).limit(8).lean(),
      Result.find({ studentId: activeChild._id, sessionId, termId, isPublished: true })
        .populate('subjectId', 'name code department')
        .lean(),
      ReportCard.findOne({ studentId: activeChild._id, isPublished: true })
        .populate('classId', 'name')
        .populate('armId', 'name')
        .populate('sessionId', 'name')
        .populate('termId', 'name nextResumptionDate')
        .sort({ createdAt: -1 })
        .lean(),
      Assignment.find({ classId, status: 'active' })
        .populate('subjectId', 'name code')
        .populate('teacherId', 'fullName')
        .sort({ dueDate: 1 })
        .lean(),
      AssignmentSubmission.find({ studentId: activeChild._id }).lean(),
      Subject.find({ classes: classId }).sort({ name: 1 }).lean(),
      Examination.find({ classId, status: 'published' })
        .populate('subjectId', 'name code')
        .sort({ examDate: 1 })
        .lean(),
      ExaminationAttempt.find({ studentId: activeChild._id }).lean(),
      Announcement.find({ $or: [{ targetRole: 'all' }, { targetRole: 'parent' }] })
        .sort({ isPinned: -1, createdAt: -1 })
        .lean(),
      Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(8).lean(),
    ]);

    const subMap = new Map(submissions.map((s) => [String(s.assignmentId), s]));
    const assignmentsWithStatus = assignments.map((a) => ({
      ...a,
      mySubmission: subMap.get(String(a._id)) || null,
    }));
    const pendingAssignmentsCount = assignmentsWithStatus.filter((a) => !a.mySubmission).length;

    const completedExamIds = new Set(
      attempts.filter((a) => a.status !== 'in_progress').map((a) => String(a.examinationId))
    );
    const upcomingExams = exams.filter((e) => !completedExamIds.has(String(e._id)));

    const avgScore =
      results.length > 0
        ? Math.round((results.reduce((sum, r) => sum + Number(r.totalScore || 0), 0) / results.length) * 10) / 10
        : 0;

    const announcements = allAnnouncements
      .filter((a) => !a.targetClassId || String(a.targetClassId) === String(classId))
      .slice(0, 6);

    res.json({
      parent: req.parentProfile,
      children: hydratedChildren,
      activeChild,
      attendanceSummary,
      recentAttendance,
      averageScore: avgScore,
      recentResults: results,
      latestReportCard,
      assignments: assignmentsWithStatus,
      pendingAssignmentsCount,
      subjects,
      upcomingExams,
      announcements,
      notifications,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: List all parents with linked wards
router.get('/', authenticate, authorize('admin'), async (_req, res) => {
  try {
    const parents = await Parent.find().sort({ fullName: 1 }).lean();
    const allStudents = await Student.find()
      .populate('classId', 'name')
      .populate('armId', 'name')
      .lean();
    const stuMap = new Map(allStudents.map((s) => [String(s._id), s]));

    const hydrated = parents.map((p) => ({
      ...p,
      children: (p.children || []).map((cid) => stuMap.get(String(cid))).filter(Boolean),
    }));

    res.json(hydrated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Create a new Parent/Guardian account and link children
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { fullName, email, password, phone, address, relationship, occupation, children } = req.body;
    if (!fullName || !email || !password || String(password).length < 8) {
      return res.status(400).json({ error: 'Full name, email, and a password of at least 8 characters are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail }).lean();
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      email: cleanEmail,
      passwordHash,
      fullName: String(fullName).trim(),
      role: 'parent',
      phone: phone ? String(phone).trim() : '',
      isActive: true,
      isDemo: false,
    });

    const parentId = `PAR-${new Date().getFullYear()}-${crypto.randomInt(100, 999)}`;
    const childIds = Array.isArray(children) ? children.filter(Boolean) : [];

    const parent = await Parent.create({
      userId: user._id,
      parentId,
      fullName: String(fullName).trim(),
      email: cleanEmail,
      phone: phone ? String(phone).trim() : '',
      address: address ? String(address).trim() : '',
      relationship: relationship ? String(relationship).trim() : 'Parent / Guardian',
      occupation: occupation ? String(occupation).trim() : '',
      children: childIds,
      isActive: true,
      isDemo: false,
    });

    await logAudit({
      user: req.user,
      action: 'CREATE_PARENT',
      resource: 'Parent',
      resourceId: parent._id,
      details: `${parent.fullName} (${parent.parentId}) linked to ${childIds.length} student(s)`,
      req,
    });

    res.status(201).json(parent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Update parent profile, status, or linked children
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const allowed = ['fullName', 'phone', 'address', 'relationship', 'occupation', 'children', 'isActive'];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    const updated = await Parent.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Parent profile not found' });

    if (updates.fullName !== undefined || updates.phone !== undefined || updates.isActive !== undefined) {
      const userUpdates = {};
      if (updates.fullName !== undefined) userUpdates.fullName = updates.fullName;
      if (updates.phone !== undefined) userUpdates.phone = updates.phone;
      if (updates.isActive !== undefined) userUpdates.isActive = Boolean(updates.isActive);
      await User.findByIdAndUpdate(updated.userId, { $set: userUpdates });
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_PARENT',
      resource: 'Parent',
      resourceId: updated._id,
      details: `Updated parent ${updated.fullName}`,
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
