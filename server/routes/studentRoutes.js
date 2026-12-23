import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  AcademicSession,
  Announcement,
  Assignment,
  AssignmentSubmission,
  ClassModel,
  Enrollment,
  Examination,
  ExaminationAttempt,
  Invoice,
  Notification,
  Payment,
  Result,
  Student,
  Subject,
  Term,
  User,
} from '../models/index.js';
import { authenticate, authorize, canParentAccessStudent, canTeacherAccess } from '../middleware/auth.js';
import { calculateAttendanceSummary } from '../services/gradingService.js';
import { logAudit } from '../services/auditService.js';
import {
  computeAgeFromDob,
  createOrRefreshStudentInvoice,
  deriveStudentNames,
  maybeGenerateInvoiceForNewStudent,
  normalizeEnrollmentType,
  normalizeTransportOption,
  roundMoney,
  withComputedAge,
} from '../services/financeService.js';

const router = express.Router();

// Student personalized dashboard
router.get('/dashboard', authenticate, authorize('student'), async (req, res) => {
  try {
    const student = await Student.findOne({ userId: req.user._id })
      .populate('classId', 'name level')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('currentTermId', 'name nextResumptionDate')
      .lean();

    if (!student) {
      return res.status(404).json({ error: 'Student academic profile not found' });
    }

    const sessionId = student.sessionId?._id || student.sessionId;
    const termId = student.currentTermId?._id || student.currentTermId;

    const [attendanceSummary, results, exams, attempts, assignments, submissions, subjects, announcements, notifications] =
      await Promise.all([
        calculateAttendanceSummary(student._id, sessionId, termId),
        Result.find({ studentId: student._id, sessionId, termId, isPublished: true })
          .populate('subjectId', 'name code')
          .lean(),
        Examination.find({ classId: student.classId?._id || student.classId, status: 'published' })
          .populate('subjectId', 'name code')
          .sort({ examDate: 1 })
          .lean(),
        ExaminationAttempt.find({ studentId: student._id }).lean(),
        Assignment.find({ classId: student.classId?._id || student.classId, status: 'active' })
          .populate('subjectId', 'name code')
          .sort({ dueDate: 1 })
          .lean(),
        AssignmentSubmission.find({ studentId: student._id }).lean(),
        Subject.find({ classes: student.classId?._id || student.classId }).lean(),
        Announcement.find({
          $or: [{ targetRole: 'all' }, { targetRole: 'student' }],
        })
          .sort({ isPinned: -1, createdAt: -1 })
          .limit(5)
          .lean(),
        Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(6).lean(),
      ]);

    const submittedAssignmentIds = new Set(submissions.map((s) => String(s.assignmentId)));
    const pendingAssignments = assignments.filter((a) => !submittedAssignmentIds.has(String(a._id)));
    const completedExamIds = new Set(
      attempts.filter((a) => a.status !== 'in_progress').map((a) => String(a.examinationId))
    );
    const upcomingExams = exams.filter((e) => !completedExamIds.has(String(e._id)));

    const avgScore =
      results.length > 0
        ? Math.round((results.reduce((sum, r) => sum + Number(r.totalScore || 0), 0) / results.length) * 10) / 10
        : 0;

    const [issuedInvoices, stuPayments] = await Promise.all([
      Invoice.find({ studentId: student._id, status: { $in: ['issued', 'partial', 'paid'] } }).lean(),
      Payment.find({ studentId: student._id }).lean(),
    ]);
    const financeSummary = {
      invoiceCount: issuedInvoices.length,
      totalExpected: roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.totalExpected || 0), 0)),
      totalPaid: roundMoney(Math.max(0, stuPayments.reduce((s, p) => s + Number(p.amount || 0), 0))),
      totalOutstanding: roundMoney(issuedInvoices.reduce((s, i) => s + Number(i.balance || 0), 0)),
      unpaidInvoicesCount: issuedInvoices.filter((i) => Number(i.balance || 0) > 0).length,
    };

    res.json({
      student: withComputedAge(student),
      attendanceSummary,
      averageScore: avgScore,
      recentResults: results,
      upcomingExams,
      pendingAssignments,
      subjectsCount: subjects.length,
      subjects,
      announcements,
      notifications,
      financeSummary,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List students (Admin: all, Teacher: assigned classes only)
router.get('/', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const query = {};
    if (req.query.classId) query.classId = req.query.classId;
    if (req.query.armId) query.armId = req.query.armId;
    if (req.query.status) query.status = req.query.status;

    if (req.user.role === 'teacher') {
      const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
      if (query.classId && !allowedClasses.includes(String(query.classId))) {
        return res.status(403).json({ error: 'Not assigned to the requested class' });
      }
      if (!query.classId) {
        query.classId = { $in: allowedClasses };
      }
    }

    let students = await Student.find(query)
      .populate('classId', 'name level')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('currentTermId', 'name')
      .sort({ fullName: 1 })
      .lean();

    students = students.map((s) => ({
      ...withComputedAge(s),
      enrollmentType: normalizeEnrollmentType(s.enrollmentType),
    }));

    if (req.query.enrollmentType) {
      const targetType = normalizeEnrollmentType(req.query.enrollmentType);
      students = students.filter((s) => s.enrollmentType === targetType);
    }

    if (req.query.search) {
      const q = String(req.query.search).toLowerCase();
      students = students.filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          (s.classId?.name || '').toLowerCase().includes(q)
      );
    }

    res.json(students);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Single student profile (student can only view self; teacher/admin within scope)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const student = await Student.findById(req.params.id)
      .populate('classId', 'name level')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('currentTermId', 'name')
      .lean();
    if (!student) return res.status(404).json({ error: 'Student not found' });

    if (req.user.role === 'student' && String(student.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Access denied to another student’s private record' });
    }
    if (req.user.role === 'parent' && !canParentAccessStudent(req.parentProfile, student._id)) {
      return res.status(403).json({ error: 'Access denied: student is not linked to your parent account' });
    }
    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: student.classId?._id || student.classId })
    ) {
      return res.status(403).json({ error: 'Student is not in your assigned classes' });
    }
    res.json(withComputedAge(student));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Register new student (Admin only)
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      fullName,
      email,
      password,
      studentId,
      gender,
      dateOfBirth,
      classId,
      armId,
      transportationOption,
      enrollmentType,
      admissionDate,
      address,
      guardianName,
      guardianPhone,
    } = req.body;

    const names = deriveStudentNames({ firstName, lastName, fullName });
    if (!names.fullName || !email || !password || !classId) {
      return res.status(400).json({ error: 'Student name, email, initial password, and class are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail }).lean();
    if (existing) return res.status(409).json({ error: 'A user with this email already exists.' });

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      email: cleanEmail,
      passwordHash,
      fullName: names.fullName,
      role: 'student',
      isActive: true,
      isDemo: false,
    });

    const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = await Term.findOne({ isCurrent: true }).lean();
    const generatedId = studentId ? String(studentId).trim().toUpperCase() : `CRV-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    const parsedAge = computeAgeFromDob(dateOfBirth);

    const student = await Student.create({
      userId: user._id,
      studentId: generatedId,
      firstName: names.firstName,
      lastName: names.lastName,
      fullName: names.fullName,
      email: cleanEmail,
      gender: gender || 'Female',
      dateOfBirth: dateOfBirth || '',
      age: parsedAge,
      classId,
      armId: armId || null,
      sessionId: currentSession?._id || null,
      currentTermId: currentTerm?._id || null,
      transportationOption: normalizeTransportOption(transportationOption),
      enrollmentType: normalizeEnrollmentType(enrollmentType),
      admissionDate: admissionDate || new Date().toISOString().slice(0, 10),
      address: address || '',
      guardianName: guardianName || '',
      guardianPhone: guardianPhone || '',
      status: 'active',
      isDemo: false,
    });

    if (currentSession) {
      await Enrollment.create({
        studentId: student._id,
        classId,
        armId: armId || null,
        sessionId: currentSession._id,
        termId: currentTerm?._id || null,
        status: 'enrolled',
      });
    }

    // Generate applicable invoice if active fee structure exists for class in current term
    const generatedInvoice = await maybeGenerateInvoiceForNewStudent(student, req.user, req);

    await logAudit({
      user: req.user,
      action: 'REGISTER_STUDENT',
      resource: 'Student',
      resourceId: student._id,
      details: `${student.fullName} (${student.studentId}) [${student.enrollmentType}]${generatedInvoice ? ` · Invoice ${generatedInvoice.invoiceNumber}` : ''}`,
      req,
    });

    const plainStudent = typeof student.toObject === 'function' ? student.toObject() : student;
    res.status(201).json({ ...plainStudent, generatedInvoice: generatedInvoice || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update / promote / transfer / archive student (Admin only)
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const allowed = [
      'firstName',
      'lastName',
      'fullName',
      'gender',
      'dateOfBirth',
      'classId',
      'armId',
      'sessionId',
      'currentTermId',
      'transportationOption',
      'enrollmentType',
      'address',
      'guardianName',
      'guardianPhone',
      'status',
    ];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    if (updates.firstName !== undefined || updates.lastName !== undefined) {
      const existing = await Student.findById(req.params.id).lean();
      if (!existing) return res.status(404).json({ error: 'Student not found' });
      const names = deriveStudentNames({
        firstName: updates.firstName ?? existing.firstName,
        lastName: updates.lastName ?? existing.lastName,
        fullName: updates.fullName ?? existing.fullName,
      });
      updates.firstName = names.firstName;
      updates.lastName = names.lastName;
      updates.fullName = names.fullName;
    }
    if (updates.dateOfBirth !== undefined) {
      updates.age = computeAgeFromDob(updates.dateOfBirth);
    }
    if (updates.transportationOption !== undefined) {
      updates.transportationOption = normalizeTransportOption(updates.transportationOption);
    }
    if (updates.enrollmentType !== undefined) {
      updates.enrollmentType = normalizeEnrollmentType(updates.enrollmentType);
    }

    const updated = await Student.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Student not found' });

    if (updates.fullName || updates.status) {
      const userUpdates = {};
      if (updates.fullName) userUpdates.fullName = updates.fullName;
      if (updates.status) userUpdates.isActive = updates.status === 'active';
      await User.findByIdAndUpdate(updated.userId, { $set: userUpdates });
    }

    if (
      (updates.enrollmentType !== undefined ||
        updates.classId !== undefined ||
        updates.transportationOption !== undefined) &&
      req.body.refreshInvoice !== false
    ) {
      const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
      const currentTerm = await Term.findOne({ isCurrent: true }).lean();
      const targetSessionId = req.body.sessionId || updated.sessionId || currentSession?._id;
      const targetTermId = req.body.termId || updated.currentTermId || currentTerm?._id;
      if (targetSessionId && targetTermId) {
        const existingInv = await Invoice.findOne({
          studentId: updated._id,
          sessionId: targetSessionId,
          termId: targetTermId,
          status: { $in: ['draft', 'issued', 'partial'] },
        }).lean();
        if (existingInv) {
          await createOrRefreshStudentInvoice({
            studentId: updated._id,
            sessionId: targetSessionId,
            termId: targetTermId,
            issueNow: existingInv.status !== 'draft',
            allowUpdateIssued: true,
            adminUser: req.user,
            req,
            notifyStudent: false,
          }).catch(() => {});
        }
      }
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_STUDENT',
      resource: 'Student',
      resourceId: updated._id,
      details: JSON.stringify(updates),
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bulk promote students to next class
router.post('/promote', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { studentIds, targetClassId, targetArmId } = req.body;
    if (!Array.isArray(studentIds) || studentIds.length === 0 || !targetClassId) {
      return res.status(400).json({ error: 'Student IDs and target class are required' });
    }
    const targetClass = await ClassModel.findById(targetClassId).lean();
    if (!targetClass) return res.status(404).json({ error: 'Target class not found' });

    await Student.updateMany(
      { _id: { $in: studentIds } },
      { $set: { classId: targetClassId, ...(targetArmId ? { armId: targetArmId } : {}) } }
    );

    await logAudit({
      user: req.user,
      action: 'PROMOTE_STUDENTS',
      resource: 'Student',
      details: `Promoted ${studentIds.length} students to ${targetClass.name}`,
      req,
    });

    res.json({ message: `Promoted ${studentIds.length} student(s) to ${targetClass.name}.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
