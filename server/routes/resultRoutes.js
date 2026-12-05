import express from 'express';
import {
  AcademicSession,
  Parent,
  ReportCard,
  Result,
  Student,
  Subject,
  Term,
} from '../models/index.js';
import {
  authenticate,
  authorize,
  canTeacherAccess,
  resolveParentStudentId,
} from '../middleware/auth.js';
import { computeGrade, generateClassReportCards, getSchoolConfigDoc } from '../services/gradingService.js';
import { notifyUsers } from '../services/notificationService.js';
import { logAudit } from '../services/auditService.js';

export const resultRouter = express.Router();
export const reportCardRouter = express.Router();

// Get results (Students: own published; Parents: linked child's published; Teacher: class student full breakdown or assigned subjects; Admin: filtered)
resultRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found' });
      query.studentId = req.studentProfile._id;
      query.isPublished = true;
    } else if (req.user.role === 'parent') {
      const childrenIds = (req.parentProfile?.children || []).map(String);
      if (req.query.studentId) {
        const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
        if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
        query.studentId = resolved.studentId;
      } else {
        query.studentId = { $in: childrenIds };
      }
      query.isPublished = true;
    } else if (req.user.role === 'teacher') {
      const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
      const allowedSubjects = (req.teacherProfile?.assignedSubjects || []).map(String);

      if (req.query.studentId) {
        const targetStudent = await Student.findById(req.query.studentId).lean();
        if (!targetStudent) return res.status(404).json({ error: 'Student not found' });
        if (!allowedClasses.includes(String(targetStudent.classId))) {
          return res.status(403).json({ error: 'Student is not in your assigned classes' });
        }
        query.studentId = targetStudent._id;
        if (req.query.classId) query.classId = req.query.classId;
        if (req.query.subjectId) query.subjectId = req.query.subjectId;
      } else {
        if (req.query.classId && !allowedClasses.includes(String(req.query.classId))) {
          return res.status(403).json({ error: 'Not assigned to this class' });
        }
        if (req.query.subjectId && !allowedSubjects.includes(String(req.query.subjectId))) {
          return res.status(403).json({ error: 'Not assigned to this subject' });
        }
        if (req.query.classId) query.classId = req.query.classId;
        else query.classId = { $in: allowedClasses };
        if (req.query.subjectId) query.subjectId = req.query.subjectId;
        else query.subjectId = { $in: allowedSubjects };
      }
    } else {
      if (req.query.classId) query.classId = req.query.classId;
      if (req.query.subjectId) query.subjectId = req.query.subjectId;
      if (req.query.studentId) query.studentId = req.query.studentId;
    }

    if (req.query.sessionId) query.sessionId = req.query.sessionId;
    if (req.query.termId) query.termId = req.query.termId;

    const results = await Result.find(query)
      .populate('studentId', 'fullName studentId')
      .populate('subjectId', 'name code department')
      .populate('classId', 'name')
      .populate('sessionId', 'name')
      .populate('termId', 'name')
      .lean();

    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Class-wide per-student multi-subject summary for teachers & admins
resultRouter.get('/student-summaries', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const { classId } = req.query;
    if (!classId) return res.status(400).json({ error: 'classId is required' });

    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId })) {
      return res.status(403).json({ error: 'Not assigned to this class' });
    }

    const currentSession = req.query.sessionId
      ? { _id: req.query.sessionId }
      : await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = req.query.termId
      ? { _id: req.query.termId }
      : await Term.findOne({ isCurrent: true }).lean();

    const resultQuery = { classId };
    const cardQuery = { classId };
    if (currentSession?._id) {
      resultQuery.sessionId = currentSession._id;
      cardQuery.sessionId = currentSession._id;
    }
    if (currentTerm?._id) {
      resultQuery.termId = currentTerm._id;
      cardQuery.termId = currentTerm._id;
    }

    const [students, classSubjects, results, reportCards] = await Promise.all([
      Student.find({ classId, status: 'active' })
        .populate('classId', 'name')
        .populate('armId', 'name')
        .sort({ fullName: 1 })
        .lean(),
      Subject.find({ classes: classId }).sort({ name: 1 }).lean(),
      Result.find(resultQuery)
        .populate('subjectId', 'name code department')
        .populate('sessionId', 'name')
        .populate('termId', 'name')
        .lean(),
      ReportCard.find(cardQuery).lean(),
    ]);

    const cardMap = new Map(reportCards.map((rc) => [String(rc.studentId), rc]));
    const summaries = students.map((stu) => {
      const stuResults = results
        .filter((r) => String(r.studentId) === String(stu._id))
        .sort((a, b) => (a.subjectId?.name || '').localeCompare(b.subjectId?.name || ''));
      const totalObtained = stuResults.reduce((s, r) => s + Number(r.totalScore || 0), 0);
      const totalPossible = stuResults.length * 100;
      const averageScore =
        stuResults.length > 0 ? Math.round((totalObtained / stuResults.length) * 10) / 10 : 0;
      const publishedCount = stuResults.filter((r) => r.isPublished).length;
      const rc = cardMap.get(String(stu._id)) || null;

      return {
        student: stu,
        subjectsGraded: stuResults.length,
        expectedSubjects: classSubjects.length,
        publishedSubjects: publishedCount,
        totalObtained,
        totalPossible,
        averageScore,
        reportCardStatus: rc ? (rc.isPublished ? 'published' : 'draft') : 'none',
        classPosition: rc?.classPosition || null,
        results: stuResults,
      };
    });

    res.json({
      classSubjectsCount: classSubjects.length,
      summaries,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Enter / update student subject scores (Teacher or Admin)
resultRouter.post('/bulk', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const { classId, subjectId, sessionId, termId, entries, correctionReason } = req.body;
    if (!classId || !subjectId || !Array.isArray(entries)) {
      return res.status(400).json({ error: 'Class, subject, and score entries are required.' });
    }

    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId, subjectId })) {
      return res.status(403).json({ error: 'You are not assigned to enter scores for this class and subject.' });
    }

    const currentSession = sessionId
      ? { _id: sessionId }
      : await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = termId ? { _id: termId } : await Term.findOne({ isCurrent: true }).lean();
    const config = await getSchoolConfigDoc();

    const saved = [];
    for (const item of entries) {
      if (!item.studentId) continue;
      const existing = await Result.findOne({
        studentId: item.studentId,
        subjectId,
        classId,
        sessionId: currentSession?._id,
        termId: currentTerm?._id,
      }).lean();

      // Prevent unauthorized edits on locked/published results unless admin or explicit correction reason
      if (existing?.locked && req.user.role !== 'admin') {
        return res.status(403).json({
          error: 'Published results are locked. Only an administrator can authorize post-publication corrections.',
        });
      }

      const caScore = Math.min(20, Math.max(0, Number(item.caScore || 0)));
      const testScore = Math.min(20, Math.max(0, Number(item.testScore || 0)));
      const examScore = Math.min(60, Math.max(0, Number(item.examScore || 0)));
      const totalScore = caScore + testScore + examScore;
      const { grade, remark } = computeGrade(totalScore, config.gradingScale);

      const auditEntry = {
        editedBy: req.user.fullName,
        role: req.user.role,
        at: new Date().toISOString(),
        previousTotal: existing?.totalScore ?? null,
        newTotal: totalScore,
        reason: correctionReason || (existing ? 'Score updated' : 'Initial score entry'),
      };

      const doc = await Result.findOneAndUpdate(
        {
          studentId: item.studentId,
          subjectId,
          classId,
          sessionId: currentSession?._id,
          termId: currentTerm?._id,
        },
        {
          $set: {
            studentId: item.studentId,
            subjectId,
            classId,
            sessionId: currentSession?._id,
            termId: currentTerm?._id,
            caScore,
            testScore,
            examScore,
            totalScore,
            grade,
            remark,
            updatedBy: req.user._id,
            auditTrail: [...(existing?.auditTrail || []), auditEntry],
          },
        },
        { upsert: true, new: true }
      );
      saved.push(doc);
    }

    await logAudit({
      user: req.user,
      action: 'SAVE_RESULTS',
      resource: 'Result',
      resourceId: `${classId}:${subjectId}`,
      details: `Saved ${saved.length} subject result entries`,
      req,
    });

    res.json({ count: saved.length, results: saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Report Cards
reportCardRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found' });
      query.studentId = req.studentProfile._id;
      query.isPublished = true;
    } else if (req.user.role === 'parent') {
      const childrenIds = (req.parentProfile?.children || []).map(String);
      if (req.query.studentId) {
        const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
        if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
        query.studentId = resolved.studentId;
      } else {
        query.studentId = { $in: childrenIds };
      }
      query.isPublished = true;
    } else {
      if (req.query.classId) query.classId = req.query.classId;
      if (req.query.studentId) query.studentId = req.query.studentId;
      if (req.user.role === 'teacher') {
        const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
        if (query.classId && !allowedClasses.includes(String(query.classId))) {
          return res.status(403).json({ error: 'Not assigned to this class' });
        }
        if (!query.classId) query.classId = { $in: allowedClasses };
      }
    }

    if (req.query.sessionId) query.sessionId = req.query.sessionId;
    if (req.query.termId) query.termId = req.query.termId;

    const cards = await ReportCard.find(query)
      .populate('studentId', 'fullName studentId gender admissionDate avatarUrl')
      .populate('classId', 'name level')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('termId', 'name nextResumptionDate')
      .sort({ createdAt: -1 })
      .lean();

    const config = await getSchoolConfigDoc();
    res.json({ reportCards: cards, schoolConfig: config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate / Publish class-wide or single student report cards (Admin or Teacher)
reportCardRouter.post('/generate', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const { classId, sessionId, termId, publish, teacherCommentsByStudent, principalCommentsByStudent } = req.body;
    if (!classId) return res.status(400).json({ error: 'Class ID is required' });

    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId })) {
      return res.status(403).json({ error: 'You are not assigned to this class' });
    }
    if (publish && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only administrators can officially publish and lock report cards.' });
    }

    const currentSession = sessionId
      ? { _id: sessionId }
      : await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = termId ? { _id: termId } : await Term.findOne({ isCurrent: true }).lean();

    const cards = await generateClassReportCards({
      classId,
      sessionId: currentSession?._id,
      termId: currentTerm?._id,
      approvedBy: req.user._id,
      publish: Boolean(publish),
      teacherCommentsByStudent: teacherCommentsByStudent || {},
      principalCommentsByStudent: principalCommentsByStudent || {},
    });

    if (publish) {
      const students = await Student.find({ classId, status: 'active' }).lean();
      await notifyUsers({
        userIds: students.map((s) => s.userId),
        title: 'Term Report Card Published',
        message: 'Your official digital report card has been approved and is ready for viewing and PDF download.',
        type: 'report_card',
        link: '/portal/student/report-cards',
      });
      const studentIds = students.map((s) => s._id);
      const linkedParents = await Parent.find({ children: { $in: studentIds }, isActive: true }).lean();
      if (linkedParents.length > 0) {
        await notifyUsers({
          userIds: linkedParents.map((p) => p.userId),
          title: 'Ward Report Card Published',
          message: 'An official term report card for your child is now available in the Parent Portal.',
          type: 'report_card',
          link: '/portal/parent/report-cards',
        });
      }
    }

    await logAudit({
      user: req.user,
      action: publish ? 'PUBLISH_REPORT_CARDS' : 'GENERATE_REPORT_CARDS',
      resource: 'ReportCard',
      resourceId: classId,
      details: `Generated ${cards.length} report cards (published: ${Boolean(publish)})`,
      req,
    });

    res.json({ count: cards.length, reportCards: cards });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update report card comments / approval (Admin or Teacher)
reportCardRouter.put('/:id', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const existing = await ReportCard.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Report card not found' });
    if (existing.isPublished && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Published report cards can only be modified by an administrator.' });
    }

    const updates = {};
    if (req.body.teacherComment !== undefined) updates.teacherComment = req.body.teacherComment;
    if (req.user.role === 'admin') {
      if (req.body.principalComment !== undefined) updates.principalComment = req.body.principalComment;
      if (req.body.promotionStatus !== undefined) updates.promotionStatus = req.body.promotionStatus;
      if (req.body.isPublished !== undefined) {
        updates.isPublished = Boolean(req.body.isPublished);
        if (updates.isPublished) {
          updates.approvedBy = req.user._id;
          updates.publishedAt = new Date().toISOString();
        }
      }
    }

    const updated = await ReportCard.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
