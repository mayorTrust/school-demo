import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  Assignment,
  AssignmentSubmission,
  Examination,
  ExaminationAttempt,
  Student,
  Teacher,
  User,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { logAudit } from '../services/auditService.js';

const router = express.Router();

// Teacher dashboard overview
router.get('/dashboard', authenticate, authorize('teacher'), async (req, res) => {
  try {
    const teacher = await Teacher.findOne({ userId: req.user._id })
      .populate('assignedClasses', 'name level')
      .populate('assignedSubjects', 'name code department')
      .lean();
    if (!teacher) return res.status(404).json({ error: 'Teacher profile not found' });

    const assignedClassIds = (teacher.assignedClasses || []).map((c) => c._id || c);

    const [studentsCount, exams, assignments, submissions] = await Promise.all([
      Student.countDocuments({ classId: { $in: assignedClassIds }, status: 'active' }),
      Examination.find({ teacherId: teacher._id })
        .populate('classId', 'name')
        .populate('subjectId', 'name code')
        .sort({ createdAt: -1 })
        .lean(),
      Assignment.find({ teacherId: teacher._id })
        .populate('classId', 'name')
        .populate('subjectId', 'name code')
        .sort({ createdAt: -1 })
        .lean(),
      AssignmentSubmission.find({ status: 'submitted' }).lean(),
    ]);

    const myExamIds = new Set(exams.map((e) => String(e._id)));
    const allAttempts = await ExaminationAttempt.find({ status: 'submitted' }).lean();
    const pendingExamMarking = allAttempts.filter((a) => myExamIds.has(String(a.examinationId))).length;

    const myAssignIds = new Set(assignments.map((a) => String(a._id)));
    const pendingAssignments = submissions.filter((s) => myAssignIds.has(String(s.assignmentId))).length;

    res.json({
      teacher,
      stats: {
        assignedClasses: assignedClassIds.length,
        assignedSubjects: (teacher.assignedSubjects || []).length,
        studentsCount,
        examsCount: exams.length,
        pendingExamMarking,
        pendingAssignments,
      },
      recentExams: exams.slice(0, 5),
      recentAssignments: assignments.slice(0, 5),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List all teachers (Admin)
router.get('/', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const teachers = await Teacher.find()
      .populate('assignedClasses', 'name level')
      .populate('assignedSubjects', 'name code')
      .sort({ fullName: 1 })
      .lean();
    res.json(teachers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create teacher (Admin)
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      staffId,
      department,
      qualification,
      phone,
      assignedClasses,
      assignedSubjects,
    } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Full name, email, and initial password are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const exists = await User.findOne({ email: cleanEmail }).lean();
    if (exists) return res.status(409).json({ error: 'A user with this email already exists.' });

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      email: cleanEmail,
      passwordHash,
      fullName: String(fullName).trim(),
      role: 'teacher',
      phone: phone || '',
      isActive: true,
      isDemo: false,
    });

    const teacher = await Teacher.create({
      userId: user._id,
      staffId: staffId ? String(staffId).trim().toUpperCase() : `STF-${new Date().getFullYear()}-${crypto.randomInt(100, 999)}`,
      fullName: String(fullName).trim(),
      email: cleanEmail,
      department: department || 'General',
      qualification: qualification || 'B.Ed.',
      phone: phone || '',
      assignedClasses: Array.isArray(assignedClasses) ? assignedClasses : [],
      assignedSubjects: Array.isArray(assignedSubjects) ? assignedSubjects : [],
      isActive: true,
      isDemo: false,
    });

    await logAudit({
      user: req.user,
      action: 'CREATE_TEACHER',
      resource: 'Teacher',
      resourceId: teacher._id,
      details: `${teacher.fullName} (${teacher.staffId})`,
      req,
    });

    res.status(201).json(teacher);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update teacher & class/subject assignments (Admin)
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const allowed = ['fullName', 'department', 'qualification', 'phone', 'assignedClasses', 'assignedSubjects', 'isActive'];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    const updated = await Teacher.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Teacher not found' });

    if (updates.fullName !== undefined || updates.isActive !== undefined || updates.phone !== undefined) {
      const uUpdates = {};
      if (updates.fullName !== undefined) uUpdates.fullName = updates.fullName;
      if (updates.isActive !== undefined) uUpdates.isActive = updates.isActive;
      if (updates.phone !== undefined) uUpdates.phone = updates.phone;
      await User.findByIdAndUpdate(updated.userId, { $set: uUpdates });
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_TEACHER',
      resource: 'Teacher',
      resourceId: updated._id,
      details: JSON.stringify(updates),
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
