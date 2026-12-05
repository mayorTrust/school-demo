import express from 'express';
import {
  AcademicSession,
  Assignment,
  AssignmentSubmission,
  LearningMaterial,
  Student,
  Term,
} from '../models/index.js';
import { authenticate, authorize, canTeacherAccess, resolveParentStudentId } from '../middleware/auth.js';
import { finalizeUploadedFile, uploadMiddleware } from '../services/uploadService.js';
import { notifyUsers } from '../services/notificationService.js';

export const assignmentRouter = express.Router();
export const submissionRouter = express.Router();
export const materialRouter = express.Router();

assignmentRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    let parentChildId = null;
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found' });
      query.classId = req.studentProfile.classId;
    } else if (req.user.role === 'parent') {
      const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
      if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
      if (!resolved.studentId) return res.json([]);
      const ward = await Student.findById(resolved.studentId).lean();
      if (!ward) return res.status(404).json({ error: 'Linked student not found' });
      parentChildId = ward._id;
      query.classId = ward.classId;
    } else if (req.user.role === 'teacher') {
      const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
      if (req.query.classId && !allowedClasses.includes(String(req.query.classId))) {
        return res.status(403).json({ error: 'Access denied to this class' });
      }
      if (req.query.classId) query.classId = req.query.classId;
      else query.teacherId = req.teacherProfile._id;
    } else if (req.query.classId) {
      query.classId = req.query.classId;
    }

    const assignments = await Assignment.find(query)
      .populate('classId', 'name')
      .populate('subjectId', 'name code')
      .populate('teacherId', 'fullName')
      .sort({ dueDate: 1 })
      .lean();

    if ((req.user.role === 'student' && req.studentProfile) || parentChildId) {
      const stuId = parentChildId || req.studentProfile._id;
      const subs = await AssignmentSubmission.find({ studentId: stuId }).lean();
      const subMap = new Map(subs.map((s) => [String(s.assignmentId), s]));
      return res.json(
        assignments.map((a) => ({
          ...a,
          mySubmission: subMap.get(String(a._id)) || null,
        }))
      );
    }

    const withCounts = await Promise.all(
      assignments.map(async (a) => ({
        ...a,
        submissionCount: await AssignmentSubmission.countDocuments({ assignmentId: a._id }),
      }))
    );
    res.json(withCounts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

assignmentRouter.post('/', authenticate, authorize('teacher', 'admin'), uploadMiddleware.single('attachment'), async (req, res) => {
  try {
    const { title, description, classId, subjectId, dueDate, maxScore } = req.body;
    if (!title || !description || !classId || !subjectId || !dueDate) {
      return res.status(400).json({ error: 'Title, description, class, subject, and due date are required.' });
    }
    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId, subjectId })) {
      return res.status(403).json({ error: 'You are not assigned to this class or subject.' });
    }

    const uploaded = await finalizeUploadedFile(req.file);
    const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = await Term.findOne({ isCurrent: true }).lean();

    const created = await Assignment.create({
      title: String(title).trim(),
      description: String(description).trim(),
      classId,
      subjectId,
      sessionId: currentSession?._id,
      termId: currentTerm?._id,
      teacherId: req.teacherProfile?._id || null,
      dueDate,
      maxScore: Number(maxScore || 20),
      attachmentUrl: uploaded?.url || '',
      attachmentName: uploaded?.fileName || '',
      status: 'active',
    });

    const students = await Student.find({ classId, status: 'active' }).lean();
    await notifyUsers({
      userIds: students.map((s) => s.userId),
      title: `New Assignment: ${created.title}`,
      message: `Due on ${created.dueDate}. View instructions in your Assignments portal.`,
      type: 'assignment',
      link: '/portal/student/assignments',
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Submissions
submissionRouter.get('/assignment/:assignmentId', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.assignmentId).lean();
    if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: assignment.classId, subjectId: assignment.subjectId })
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const submissions = await AssignmentSubmission.find({ assignmentId: assignment._id })
      .populate('studentId', 'fullName studentId')
      .sort({ submittedAt: -1 })
      .lean();
    res.json({ assignment, submissions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

submissionRouter.post('/', authenticate, authorize('student'), uploadMiddleware.single('file'), async (req, res) => {
  try {
    const { assignmentId, content } = req.body;
    if (!assignmentId) return res.status(400).json({ error: 'Assignment ID is required' });

    const assignment = await Assignment.findById(assignmentId).lean();
    if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
    if (String(assignment.classId) !== String(req.studentProfile?.classId)) {
      return res.status(403).json({ error: 'This assignment is not for your class' });
    }

    const uploaded = await finalizeUploadedFile(req.file);
    if (!content && !uploaded) {
      return res.status(400).json({ error: 'Please provide written work or upload a PDF/image file.' });
    }

    const saved = await AssignmentSubmission.findOneAndUpdate(
      { assignmentId, studentId: req.studentProfile._id },
      {
        $set: {
          assignmentId,
          studentId: req.studentProfile._id,
          content: content ? String(content).trim() : '',
          ...(uploaded ? { fileUrl: uploaded.url, fileName: uploaded.fileName } : {}),
          submittedAt: new Date().toISOString(),
          status: 'submitted',
        },
      },
      { upsert: true, new: true }
    );

    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

submissionRouter.put('/:id/grade', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const sub = await AssignmentSubmission.findById(req.params.id).lean();
    if (!sub) return res.status(404).json({ error: 'Submission not found' });
    const assignment = await Assignment.findById(sub.assignmentId).lean();
    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: assignment.classId, subjectId: assignment.subjectId })
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const score = Math.min(Number(assignment?.maxScore || 100), Math.max(0, Number(req.body.score || 0)));
    const updated = await AssignmentSubmission.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          score,
          feedback: req.body.feedback || '',
          status: 'graded',
          gradedBy: req.user._id,
        },
      },
      { new: true }
    );

    const stu = await Student.findById(sub.studentId).lean();
    if (stu?.userId) {
      await notifyUsers({
        userIds: [stu.userId],
        title: `Assignment Graded: ${assignment?.title || 'Assignment'}`,
        message: `You scored ${score}/${assignment?.maxScore || 20}. Check teacher feedback.`,
        type: 'assignment',
        link: '/portal/student/assignments',
      });
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Learning Materials
materialRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student' && req.studentProfile) {
      query.classId = req.studentProfile.classId;
    } else if (req.user.role === 'parent') {
      const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
      if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
      if (!resolved.studentId) return res.json([]);
      const ward = await Student.findById(resolved.studentId).lean();
      if (!ward) return res.status(404).json({ error: 'Linked student not found' });
      query.classId = ward.classId;
    } else if (req.user.role === 'teacher') {
      const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
      if (req.query.classId && !allowedClasses.includes(String(req.query.classId))) {
        return res.status(403).json({ error: 'Access denied' });
      }
      if (req.query.classId) query.classId = req.query.classId;
      else query.teacherId = req.teacherProfile._id;
    } else if (req.query.classId) {
      query.classId = req.query.classId;
    }

    const materials = await LearningMaterial.find(query)
      .populate('subjectId', 'name code')
      .populate('classId', 'name')
      .populate('teacherId', 'fullName')
      .sort({ createdAt: -1 })
      .lean();
    res.json(materials);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

materialRouter.post('/', authenticate, authorize('teacher', 'admin'), uploadMiddleware.single('file'), async (req, res) => {
  try {
    const { title, description, subjectId, classId, externalUrl } = req.body;
    if (!title || !subjectId || !classId) {
      return res.status(400).json({ error: 'Title, subject, and class are required.' });
    }
    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId, subjectId })) {
      return res.status(403).json({ error: 'You are not assigned to this class or subject.' });
    }

    const uploaded = await finalizeUploadedFile(req.file);
    const material = await LearningMaterial.create({
      title: String(title).trim(),
      description: description || '',
      subjectId,
      classId,
      teacherId: req.teacherProfile?._id || null,
      fileUrl: uploaded?.url || '',
      fileName: uploaded?.fileName || '',
      fileType: uploaded?.fileType || (externalUrl ? 'link' : 'guide'),
      externalUrl: externalUrl || '',
    });

    const students = await Student.find({ classId, status: 'active' }).lean();
    await notifyUsers({
      userIds: students.map((s) => s.userId),
      title: `New Learning Material: ${material.title}`,
      message: 'A new study resource has been added to your Learning Materials library.',
      type: 'material',
      link: '/portal/student/materials',
    });

    res.status(201).json(material);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

materialRouter.delete('/:id', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    await LearningMaterial.findByIdAndDelete(req.params.id);
    res.json({ message: 'Material deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
