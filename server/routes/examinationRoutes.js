import express from 'express';
import {
  AcademicSession,
  Answer,
  Assessment,
  Examination,
  ExaminationAttempt,
  Question,
  Student,
  Term,
} from '../models/index.js';
import { authenticate, authorize, canTeacherAccess } from '../middleware/auth.js';
import { finalizeUploadedFile, uploadMiddleware } from '../services/uploadService.js';
import { notifyUsers } from '../services/notificationService.js';
import { logAudit } from '../services/auditService.js';

export const examinationRouter = express.Router();
export const questionRouter = express.Router();
export const attemptRouter = express.Router();

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function stripQuestionSecrets(q, includeAnswers = false) {
  const copy = { ...q };
  if (!includeAnswers) {
    delete copy.correctAnswer;
  }
  return copy;
}

// List examinations
examinationRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student') {
      if (!req.studentProfile) return res.status(404).json({ error: 'Student profile not found' });
      query.classId = req.studentProfile.classId;
      query.status = { $in: ['published', 'closed'] };
    } else if (req.user.role === 'teacher') {
      const allowedClasses = (req.teacherProfile?.assignedClasses || []).map(String);
      if (req.query.classId && !allowedClasses.includes(String(req.query.classId))) {
        return res.status(403).json({ error: 'Not assigned to this class' });
      }
      if (req.query.classId) query.classId = req.query.classId;
      else query.teacherId = req.teacherProfile._id;
    } else if (req.query.classId) {
      query.classId = req.query.classId;
    }

    if (req.query.type) query.type = req.query.type;

    const exams = await Examination.find(query)
      .populate('classId', 'name')
      .populate('subjectId', 'name code')
      .populate('teacherId', 'fullName')
      .sort({ examDate: -1, createdAt: -1 })
      .lean();

    if (req.user.role === 'student' && req.studentProfile) {
      const attempts = await ExaminationAttempt.find({ studentId: req.studentProfile._id }).lean();
      const attemptMap = new Map(attempts.map((a) => [String(a.examinationId), a]));
      const enriched = exams.map((e) => {
        const att = attemptMap.get(String(e._id));
        return {
          ...e,
          myAttempt: att
            ? {
                _id: att._id,
                status: att.status,
                startedAt: att.startedAt,
                expiresAt: att.expiresAt,
                submittedAt: att.submittedAt,
                totalScore: e.resultsPublished ? att.totalScore : null,
                maxScore: att.maxScore,
                teacherFeedback: e.resultsPublished ? att.teacherFeedback : '',
              }
            : null,
        };
      });
      return res.json(enriched);
    }

    const withCounts = await Promise.all(
      exams.map(async (e) => {
        const [qCount, aCount] = await Promise.all([
          Question.countDocuments({ examinationId: e._id }),
          ExaminationAttempt.countDocuments({ examinationId: e._id }),
        ]);
        return { ...e, questionCount: qCount, attemptCount: aCount };
      })
    );

    res.json(withCounts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single exam details (questions stripped of correctAnswer for students)
examinationRouter.get('/:id', authenticate, async (req, res) => {
  try {
    const exam = await Examination.findById(req.params.id)
      .populate('classId', 'name')
      .populate('subjectId', 'name code')
      .populate('teacherId', 'fullName')
      .lean();
    if (!exam) return res.status(404).json({ error: 'Examination not found' });

    if (req.user.role === 'student') {
      if (String(exam.classId?._id || exam.classId) !== String(req.studentProfile?.classId)) {
        return res.status(403).json({ error: 'This assessment is not assigned to your class' });
      }
      if (exam.status === 'draft') {
        return res.status(403).json({ error: 'Assessment is not yet published' });
      }
      const questionCount = await Question.countDocuments({ examinationId: exam._id });
      const attempt = await ExaminationAttempt.findOne({
        examinationId: exam._id,
        studentId: req.studentProfile._id,
      }).lean();
      return res.json({ exam, questionCount, attempt });
    }

    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, {
        classId: exam.classId?._id || exam.classId,
        subjectId: exam.subjectId?._id || exam.subjectId,
      })
    ) {
      return res.status(403).json({ error: 'You do not have access to this examination' });
    }

    const questions = await Question.find({ examinationId: exam._id }).sort({ order: 1 }).lean();
    res.json({ exam, questions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create examination / test / quiz (Teacher or Admin)
examinationRouter.post('/', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const {
      title,
      type,
      classId,
      subjectId,
      instructions,
      examDate,
      startTime,
      endTime,
      durationMinutes,
      totalMarks,
      randomizeQuestions,
      randomizeOptions,
      questions,
    } = req.body;

    if (!title || !classId || !subjectId || !examDate) {
      return res.status(400).json({ error: 'Title, class, subject, and date are required.' });
    }

    if (req.user.role === 'teacher' && !canTeacherAccess(req.teacherProfile, { classId, subjectId })) {
      return res.status(403).json({ error: 'You can only create assessments for your assigned classes and subjects.' });
    }

    const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = await Term.findOne({ isCurrent: true }).lean();

    const exam = await Examination.create({
      title: String(title).trim(),
      type: type || 'examination',
      classId,
      subjectId,
      sessionId: currentSession?._id,
      termId: currentTerm?._id,
      teacherId: req.teacherProfile?._id || null,
      instructions: instructions || 'Answer all questions carefully before submitting.',
      examDate,
      startTime: startTime || '08:00',
      endTime: endTime || '23:59',
      durationMinutes: Number(durationMinutes || 45),
      totalMarks: Number(totalMarks || 0),
      randomizeQuestions: Boolean(randomizeQuestions),
      randomizeOptions: Boolean(randomizeOptions),
      status: 'draft',
      resultsPublished: false,
    });

    if (Array.isArray(questions) && questions.length > 0) {
      let computedMarks = 0;
      const qDocs = questions.map((q, idx) => {
        const m = Number(q.marks || 2);
        computedMarks += m;
        return {
          examinationId: exam._id,
          type: q.type || 'mcq',
          prompt: q.prompt,
          imageUrl: q.imageUrl || '',
          options: Array.isArray(q.options) ? q.options : [],
          correctAnswer: q.correctAnswer || '',
          marks: m,
          order: idx + 1,
        };
      });
      await Question.create(qDocs);
      if (!totalMarks) {
        await Examination.findByIdAndUpdate(exam._id, { $set: { totalMarks: computedMarks } });
        exam.totalMarks = computedMarks;
      }
    }

    res.status(201).json(exam);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update / Publish / Close examination
examinationRouter.put('/:id', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const existing = await Examination.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: 'Examination not found' });

    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: existing.classId, subjectId: existing.subjectId })
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const allowed = [
      'title',
      'type',
      'instructions',
      'examDate',
      'startTime',
      'endTime',
      'durationMinutes',
      'totalMarks',
      'randomizeQuestions',
      'randomizeOptions',
      'status',
      'resultsPublished',
    ];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    const updated = await Examination.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });

    if (updates.status === 'published' && existing.status !== 'published') {
      const students = await Student.find({ classId: existing.classId, status: 'active' }).lean();
      await notifyUsers({
        userIds: students.map((s) => s.userId),
        title: `New Assessment Published: ${updated.title}`,
        message: `Scheduled for ${updated.examDate} (${updated.durationMinutes} mins).`,
        type: 'exam',
        link: '/portal/student/exams',
      });
    }

    if (updates.resultsPublished === true && !existing.resultsPublished) {
      const attempts = await ExaminationAttempt.find({ examinationId: existing._id }).lean();
      const stuIds = attempts.map((a) => a.studentId);
      const students = await Student.find({ _id: { $in: stuIds } }).lean();
      await notifyUsers({
        userIds: students.map((s) => s.userId),
        title: `Results Released: ${updated.title}`,
        message: 'Your examination score and feedback are now available in your portal.',
        type: 'result',
        link: '/portal/student/exams',
      });

      // Record into Assessment table
      for (const att of attempts) {
        if (att.status === 'graded' || att.status === 'submitted') {
          await Assessment.findOneAndUpdate(
            { studentId: att.studentId, sourceExamId: existing._id },
            {
              $set: {
                studentId: att.studentId,
                subjectId: existing.subjectId,
                classId: existing.classId,
                sessionId: existing.sessionId,
                termId: existing.termId,
                title: existing.title,
                score: att.totalScore,
                maxScore: att.maxScore || existing.totalMarks,
                sourceExamId: existing._id,
                recordedBy: req.user._id,
              },
            },
            { upsert: true, new: true }
          );
        }
      }
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE_EXAMINATION',
      resource: 'Examination',
      resourceId: updated._id,
      details: JSON.stringify(updates),
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start or resume examination attempt (Student only, server timer & security checks)
examinationRouter.post('/:id/start', authenticate, authorize('student'), async (req, res) => {
  try {
    const exam = await Examination.findById(req.params.id)
      .populate('subjectId', 'name code')
      .populate('classId', 'name')
      .lean();
    if (!exam) return res.status(404).json({ error: 'Examination not found' });

    if (String(exam.classId?._id || exam.classId) !== String(req.studentProfile?.classId)) {
      return res.status(403).json({ error: 'You are not enrolled in the class for this assessment' });
    }
    if (exam.status !== 'published') {
      return res.status(403).json({ error: 'This examination is currently closed or in draft mode' });
    }

    const existingAttempt = await ExaminationAttempt.findOne({
      examinationId: exam._id,
      studentId: req.studentProfile._id,
    }).lean();

    const rawQuestions = await Question.find({ examinationId: exam._id }).sort({ order: 1 }).lean();
    if (rawQuestions.length === 0) {
      return res.status(400).json({ error: 'No questions have been configured for this examination yet.' });
    }

    if (existingAttempt) {
      if (existingAttempt.status !== 'in_progress') {
        return res.status(409).json({ error: 'You have already submitted this examination.' });
      }
      const now = Date.now();
      const expiresMs = new Date(existingAttempt.expiresAt).getTime();
      if (now >= expiresMs) {
        const finalized = await finalizeAttempt(existingAttempt._id, req.studentProfile._id, true);
        return res.status(409).json({ error: 'Examination time has expired. Your saved answers were auto-submitted.', attempt: finalized });
      }

      const qMap = new Map(rawQuestions.map((q) => [String(q._id), q]));
      const orderedQuestions = (existingAttempt.questionOrder || [])
        .map((qid) => qMap.get(String(qid)))
        .filter(Boolean)
        .map((q) => {
          const clean = stripQuestionSecrets(q, false);
          const customOpts = existingAttempt.optionOrders?.[String(q._id)];
          if (Array.isArray(customOpts) && customOpts.length > 0) clean.options = customOpts;
          return clean;
        });

      const savedAnswers = await Answer.find({ attemptId: existingAttempt._id }).lean();
      return res.json({
        exam,
        attempt: existingAttempt,
        remainingSeconds: Math.max(0, Math.floor((expiresMs - now) / 1000)),
        questions: orderedQuestions,
        savedAnswers,
      });
    }

    const orderedList = exam.randomizeQuestions ? shuffleArray(rawQuestions) : rawQuestions;
    const questionOrder = orderedList.map((q) => String(q._id));
    const optionOrders = {};
    const sanitizedQuestions = orderedList.map((q) => {
      const clean = stripQuestionSecrets(q, false);
      if (exam.randomizeOptions && q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 1) {
        const shuffledOpts = shuffleArray(q.options);
        optionOrders[String(q._id)] = shuffledOpts;
        clean.options = shuffledOpts;
      }
      return clean;
    });

    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + Number(exam.durationMinutes || 30) * 60 * 1000);
    const maxScore = rawQuestions.reduce((sum, q) => sum + Number(q.marks || 0), 0);

    const attempt = await ExaminationAttempt.create({
      examinationId: exam._id,
      studentId: req.studentProfile._id,
      questionOrder,
      optionOrders,
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      status: 'in_progress',
      maxScore,
      flaggedQuestions: [],
      activityLog: [{ event: 'STARTED', at: startedAt.toISOString() }],
    });

    res.status(201).json({
      exam,
      attempt,
      remainingSeconds: Number(exam.durationMinutes || 30) * 60,
      questions: sanitizedQuestions,
      savedAnswers: [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Question bank CRUD
questionRouter.post('/', authenticate, authorize('teacher', 'admin'), uploadMiddleware.single('image'), async (req, res) => {
  try {
    const { examinationId, type, prompt, options, correctAnswer, marks, order } = req.body;
    if (!examinationId || !type || !prompt) {
      return res.status(400).json({ error: 'Examination ID, question type, and prompt are required.' });
    }
    const exam = await Examination.findById(examinationId).lean();
    if (!exam) return res.status(404).json({ error: 'Examination not found' });
    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: exam.classId, subjectId: exam.subjectId })
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const uploaded = await finalizeUploadedFile(req.file);
    const parsedOptions = typeof options === 'string' ? JSON.parse(options || '[]') : Array.isArray(options) ? options : [];
    const qCount = await Question.countDocuments({ examinationId });

    const q = await Question.create({
      examinationId,
      type,
      prompt: String(prompt).trim(),
      imageUrl: uploaded?.url || '',
      options: parsedOptions,
      correctAnswer: correctAnswer ? String(correctAnswer).trim() : '',
      marks: Number(marks || 2),
      order: Number(order || qCount + 1),
    });

    const allQ = await Question.find({ examinationId }).lean();
    const totalMarks = allQ.reduce((sum, item) => sum + Number(item.marks || 0), 0);
    await Examination.findByIdAndUpdate(examinationId, { $set: { totalMarks } });

    res.status(201).json(q);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

questionRouter.delete('/:id', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const q = await Question.findById(req.params.id).lean();
    if (!q) return res.status(404).json({ error: 'Question not found' });
    await Question.findByIdAndDelete(req.params.id);
    const allQ = await Question.find({ examinationId: q.examinationId }).lean();
    const totalMarks = allQ.reduce((sum, item) => sum + Number(item.marks || 0), 0);
    await Examination.findByIdAndUpdate(q.examinationId, { $set: { totalMarks } });
    res.json({ message: 'Question deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function finalizeAttempt(attemptId, studentId, autoExpired = false) {
  const attempt = await ExaminationAttempt.findById(attemptId).lean();
  if (!attempt) return null;
  if (attempt.status !== 'in_progress') return attempt;

  const questions = await Question.find({ examinationId: attempt.examinationId }).lean();
  const answers = await Answer.find({ attemptId: attempt._id }).lean();
  const ansMap = new Map(answers.map((a) => [String(a.questionId), a]));

  let objectiveScore = 0;
  let hasSubjective = false;
  let maxScore = 0;

  for (const q of questions) {
    const qMarks = Number(q.marks || 0);
    maxScore += qMarks;
    const ans = ansMap.get(String(q._id));

    if (['mcq', 'true_false', 'fill_gap'].includes(q.type)) {
      const studentResp = String(ans?.selectedOption || ans?.responseText || '').trim().toLowerCase();
      const expected = String(q.correctAnswer || '').trim().toLowerCase();
      const isCorrect = Boolean(expected) && studentResp === expected;
      const awarded = isCorrect ? qMarks : 0;
      objectiveScore += awarded;

      if (ans) {
        await Answer.findByIdAndUpdate(ans._id, {
          $set: { isCorrect, marksAwarded: awarded, maxMarks: qMarks },
        });
      } else {
        await Answer.create({
          attemptId: attempt._id,
          questionId: q._id,
          studentId,
          responseText: '',
          selectedOption: '',
          isCorrect: false,
          marksAwarded: 0,
          maxMarks: qMarks,
        });
      }
    } else {
      hasSubjective = true;
      if (ans) {
        await Answer.findByIdAndUpdate(ans._id, { $set: { maxMarks: qMarks } });
      } else {
        await Answer.create({
          attemptId: attempt._id,
          questionId: q._id,
          studentId,
          responseText: '',
          selectedOption: '',
          isCorrect: null,
          marksAwarded: 0,
          maxMarks: qMarks,
        });
      }
    }
  }

  const nextStatus = hasSubjective ? 'submitted' : 'graded';
  const totalScore = objectiveScore + Number(attempt.subjectiveScore || 0);

  const updated = await ExaminationAttempt.findByIdAndUpdate(
    attempt._id,
    {
      $set: {
        submittedAt: new Date().toISOString(),
        status: nextStatus,
        objectiveScore,
        totalScore,
        maxScore,
        activityLog: [
          ...(attempt.activityLog || []),
          { event: autoExpired ? 'AUTO_SUBMITTED_EXPIRED' : 'SUBMITTED', at: new Date().toISOString() },
        ],
      },
    },
    { new: true }
  );

  return updated;
}

// Autosave single answer or flagged questions
attemptRouter.put('/:attemptId/answer', authenticate, authorize('student'), async (req, res) => {
  try {
    const attempt = await ExaminationAttempt.findById(req.params.attemptId).lean();
    if (!attempt || String(attempt.studentId) !== String(req.studentProfile?._id)) {
      return res.status(404).json({ error: 'Attempt not found' });
    }
    if (attempt.status !== 'in_progress') {
      return res.status(409).json({ error: 'Examination has already been submitted' });
    }
    if (Date.now() > new Date(attempt.expiresAt).getTime() + 15000) {
      const finalized = await finalizeAttempt(attempt._id, req.studentProfile._id, true);
      return res.status(409).json({ error: 'Time expired; attempt auto-submitted', attempt: finalized });
    }

    const { questionId, selectedOption, responseText, flaggedQuestions } = req.body;
    if (Array.isArray(flaggedQuestions)) {
      await ExaminationAttempt.findByIdAndUpdate(attempt._id, { $set: { flaggedQuestions } });
    }

    if (questionId) {
      const q = await Question.findById(questionId).lean();
      if (!q || String(q.examinationId) !== String(attempt.examinationId)) {
        return res.status(400).json({ error: 'Invalid question for this examination' });
      }
      const saved = await Answer.findOneAndUpdate(
        { attemptId: attempt._id, questionId },
        {
          $set: {
            attemptId: attempt._id,
            questionId,
            studentId: req.studentProfile._id,
            selectedOption: selectedOption !== undefined ? String(selectedOption) : '',
            responseText: responseText !== undefined ? String(responseText) : '',
            maxMarks: Number(q.marks || 0),
          },
        },
        { upsert: true, new: true }
      );
      return res.json({ saved });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Submit examination attempt
attemptRouter.post('/:attemptId/submit', authenticate, authorize('student'), async (req, res) => {
  try {
    const attempt = await ExaminationAttempt.findById(req.params.attemptId).lean();
    if (!attempt || String(attempt.studentId) !== String(req.studentProfile?._id)) {
      return res.status(404).json({ error: 'Attempt not found' });
    }
    if (attempt.status !== 'in_progress') {
      return res.status(409).json({ error: 'Duplicate submission prevented: attempt already submitted' });
    }

    const finalized = await finalizeAttempt(attempt._id, req.studentProfile._id, false);
    const exam = await Examination.findById(attempt.examinationId).lean();

    res.json({
      attempt: {
        ...finalized,
        totalScore: exam?.resultsPublished ? finalized.totalScore : null,
      },
      message: 'Examination submitted successfully.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Teacher / Admin list attempts for an exam
attemptRouter.get('/exam/:examId', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const exam = await Examination.findById(req.params.examId).lean();
    if (!exam) return res.status(404).json({ error: 'Examination not found' });
    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: exam.classId, subjectId: exam.subjectId })
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const attempts = await ExaminationAttempt.find({ examinationId: exam._id })
      .populate('studentId', 'fullName studentId')
      .sort({ submittedAt: -1 })
      .lean();
    res.json({ exam, attempts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// View attempt detail + answers (Teacher/Admin always; Student only after resultsPublished)
attemptRouter.get('/:attemptId', authenticate, async (req, res) => {
  try {
    const attempt = await ExaminationAttempt.findById(req.params.attemptId)
      .populate('studentId', 'fullName studentId')
      .lean();
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });

    const exam = await Examination.findById(attempt.examinationId)
      .populate('subjectId', 'name code')
      .populate('classId', 'name')
      .lean();

    if (req.user.role === 'student') {
      if (String(attempt.studentId?._id || attempt.studentId) !== String(req.studentProfile?._id)) {
        return res.status(403).json({ error: 'Access denied' });
      }
      if (!exam?.resultsPublished) {
        return res.status(403).json({ error: 'Examination results have not been released by the teacher yet.' });
      }
    }

    const [questions, answers] = await Promise.all([
      Question.find({ examinationId: attempt.examinationId }).sort({ order: 1 }).lean(),
      Answer.find({ attemptId: attempt._id }).lean(),
    ]);

    res.json({ exam, attempt, questions, answers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Teacher manual marking of subjective questions
attemptRouter.put('/:attemptId/grade', authenticate, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const attempt = await ExaminationAttempt.findById(req.params.attemptId).lean();
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });

    const exam = await Examination.findById(attempt.examinationId).lean();
    if (
      req.user.role === 'teacher' &&
      !canTeacherAccess(req.teacherProfile, { classId: exam.classId, subjectId: exam.subjectId })
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { marks, teacherFeedback } = req.body; // marks: [{ answerId, marksAwarded, teacherComment }]
    if (Array.isArray(marks)) {
      for (const m of marks) {
        const ans = await Answer.findById(m.answerId).lean();
        if (!ans || String(ans.attemptId) !== String(attempt._id)) continue;
        const clamped = Math.min(Number(ans.maxMarks || 0), Math.max(0, Number(m.marksAwarded || 0)));
        await Answer.findByIdAndUpdate(ans._id, {
          $set: {
            marksAwarded: clamped,
            teacherComment: m.teacherComment || '',
            markedBy: req.user._id,
          },
        });
      }
    }

    const allAnswers = await Answer.find({ attemptId: attempt._id }).lean();
    const questions = await Question.find({ examinationId: attempt.examinationId }).lean();
    const qTypeMap = new Map(questions.map((q) => [String(q._id), q.type]));

    let objectiveScore = 0;
    let subjectiveScore = 0;
    for (const a of allAnswers) {
      const qType = qTypeMap.get(String(a.questionId));
      if (['mcq', 'true_false', 'fill_gap'].includes(qType)) {
        objectiveScore += Number(a.marksAwarded || 0);
      } else {
        subjectiveScore += Number(a.marksAwarded || 0);
      }
    }

    const totalScore = objectiveScore + subjectiveScore;
    const updated = await ExaminationAttempt.findByIdAndUpdate(
      attempt._id,
      {
        $set: {
          objectiveScore,
          subjectiveScore,
          totalScore,
          status: 'graded',
          gradedBy: req.user._id,
          teacherFeedback: teacherFeedback ?? attempt.teacherFeedback,
        },
      },
      { new: true }
    );

    await logAudit({
      user: req.user,
      action: 'GRADE_EXAM_ATTEMPT',
      resource: 'ExaminationAttempt',
      resourceId: attempt._id,
      details: `Graded attempt: ${totalScore}/${attempt.maxScore}`,
      req,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
