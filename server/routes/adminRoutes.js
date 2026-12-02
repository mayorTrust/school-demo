import express from 'express';
import {
  AcademicSession,
  ActivityLog,
  AdmissionApplication,
  Attendance,
  ClassModel,
  ContactInquiry,
  Examination,
  ExaminationAttempt,
  ReportCard,
  Result,
  SchoolConfig,
  Student,
  Subject,
  Teacher,
  Term,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { getSchoolConfigDoc } from '../services/gradingService.js';
import { logAudit } from '../services/auditService.js';

const router = express.Router();

router.get('/overview', authenticate, authorize('admin'), async (_req, res) => {
  try {
    const [
      studentCount,
      teacherCount,
      classCount,
      subjectCount,
      currentSession,
      currentTerm,
      examsCount,
      attemptsCount,
      pendingAdmissions,
      newInquiries,
      recentLogs,
      allAttendance,
      allResults,
      classes,
    ] = await Promise.all([
      Student.countDocuments({ status: 'active' }),
      Teacher.countDocuments({ isActive: true }),
      ClassModel.countDocuments(),
      Subject.countDocuments(),
      AcademicSession.findOne({ isCurrent: true }).lean(),
      Term.findOne({ isCurrent: true }).lean(),
      Examination.countDocuments(),
      ExaminationAttempt.countDocuments(),
      AdmissionApplication.countDocuments({ status: { $in: ['pending', 'under_review'] } }),
      ContactInquiry.countDocuments({ status: 'new' }),
      ActivityLog.find().sort({ createdAt: -1 }).limit(12).lean(),
      Attendance.find().lean(),
      Result.find().lean(),
      ClassModel.find().sort({ order: 1 }).lean(),
    ]);

    const totalAtt = allAttendance.length;
    const presentAtt = allAttendance.filter((a) => ['present', 'late', 'excused'].includes(a.status)).length;
    const attendanceRate = totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 1000) / 10 : 100;

    // Class performance comparison chart data
    const classPerformance = await Promise.all(
      classes.map(async (cls) => {
        const clsResults = allResults.filter((r) => String(r.classId) === String(cls._id));
        const avg =
          clsResults.length > 0
            ? Math.round((clsResults.reduce((s, r) => s + Number(r.totalScore || 0), 0) / clsResults.length) * 10) / 10
            : 0;
        const count = await Student.countDocuments({ classId: cls._id, status: 'active' });
        return {
          className: cls.name,
          students: count,
          averageScore: avg,
        };
      })
    );

    res.json({
      stats: {
        students: studentCount,
        teachers: teacherCount,
        classes: classCount,
        subjects: subjectCount,
        examsCount,
        attemptsCount,
        attendanceRate,
        pendingAdmissions,
        newInquiries,
      },
      currentSession,
      currentTerm,
      recentLogs,
      classPerformance,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/config', authenticate, authorize('admin'), async (_req, res) => {
  try {
    const config = await getSchoolConfigDoc();
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/config', authenticate, authorize('admin'), async (req, res) => {
  try {
    const allowed = [
      'schoolName',
      'motto',
      'email',
      'phone',
      'address',
      'principalName',
      'principalTitle',
      'principalMessage',
      'showClassPosition',
      'nextResumptionDate',
      'gradingScale',
      'academicCalendar',
    ];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    const updated = await SchoolConfig.findOneAndUpdate(
      { key: 'default' },
      { $set: updates },
      { upsert: true, new: true }
    );

    await logAudit({
      user: req.user,
      action: 'UPDATE_SCHOOL_CONFIG',
      resource: 'SchoolConfig',
      details: 'Updated school configuration and/or grading boundaries',
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/admissions', authenticate, authorize('admin'), async (_req, res) => {
  try {
    const [applications, inquiries] = await Promise.all([
      AdmissionApplication.find().sort({ createdAt: -1 }).lean(),
      ContactInquiry.find().sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ applications, inquiries });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/admissions/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { status, notes } = req.body;
    const updated = await AdmissionApplication.findByIdAndUpdate(
      req.params.id,
      { $set: { ...(status ? { status } : {}), ...(notes !== undefined ? { notes } : {}) } },
      { new: true }
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/inquiries/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const updated = await ContactInquiry.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status || 'responded' } },
      { new: true }
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/audit-logs', authenticate, authorize('admin'), async (_req, res) => {
  try {
    const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Structured reports data for PDF / Excel export
router.get('/reports-export', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const [students, results, reportCards] = await Promise.all([
      Student.find({ status: 'active' }).populate('classId', 'name').populate('armId', 'name').lean(),
      Result.find().populate('studentId', 'fullName studentId').populate('subjectId', 'name code').populate('classId', 'name').lean(),
      ReportCard.find().populate('studentId', 'fullName studentId').populate('classId', 'name').populate('termId', 'name').populate('sessionId', 'name').lean(),
    ]);
    res.json({ students, results, reportCards });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
