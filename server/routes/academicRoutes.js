import express from 'express';
import {
  AcademicSession,
  Announcement,
  ClassArm,
  ClassModel,
  Notification,
  Student,
  Subject,
  Term,
  Timetable,
} from '../models/index.js';
import { authenticate, authorize, resolveParentStudentId } from '../middleware/auth.js';
import { notifyUsers } from '../services/notificationService.js';
import { logAudit } from '../services/auditService.js';

export const classRouter = express.Router();

classRouter.get('/', authenticate, async (_req, res) => {
  try {
    const [classes, arms, sessions, terms] = await Promise.all([
      ClassModel.find().sort({ order: 1 }).lean(),
      ClassArm.find().populate('classTeacherId', 'fullName staffId').lean(),
      AcademicSession.find().sort({ name: -1 }).lean(),
      Term.find().populate('sessionId', 'name isCurrent').lean(),
    ]);
    res.json({ classes, arms, sessions, terms });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

classRouter.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { name, level, order, description } = req.body;
    if (!name || !level) return res.status(400).json({ error: 'Class name and level are required' });
    const cls = await ClassModel.create({ name: String(name).trim(), level, order: Number(order || 1), description: description || '' });
    await ClassArm.create({ name: 'A', classId: cls._id, capacity: 35 });
    res.status(201).json(cls);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

classRouter.post('/arms', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { name, classId, classTeacherId, capacity } = req.body;
    if (!name || !classId) return res.status(400).json({ error: 'Arm name and classId are required' });
    const arm = await ClassArm.create({
      name: String(name).trim().toUpperCase(),
      classId,
      classTeacherId: classTeacherId || null,
      capacity: Number(capacity || 35),
    });
    res.status(201).json(arm);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

classRouter.post('/sessions', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { name, startDate, endDate, isCurrent } = req.body;
    if (!name || !startDate || !endDate) return res.status(400).json({ error: 'Session name and dates are required' });
    if (isCurrent) {
      await AcademicSession.updateMany({}, { $set: { isCurrent: false } });
    }
    const session = await AcademicSession.create({ name, startDate, endDate, isCurrent: Boolean(isCurrent) });
    await logAudit({ user: req.user, action: 'CREATE_SESSION', resource: 'AcademicSession', resourceId: session._id, details: name, req });
    res.status(201).json(session);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

classRouter.put('/sessions/:id/activate', authenticate, authorize('admin'), async (req, res) => {
  try {
    await AcademicSession.updateMany({}, { $set: { isCurrent: false } });
    const session = await AcademicSession.findByIdAndUpdate(req.params.id, { $set: { isCurrent: true } }, { new: true });
    res.json(session);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

classRouter.post('/terms', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { sessionId, name, startDate, endDate, nextResumptionDate, isCurrent } = req.body;
    if (!sessionId || !name || !startDate || !endDate) {
      return res.status(400).json({ error: 'Session, term name, start date, and end date are required' });
    }
    if (isCurrent) {
      await Term.updateMany({}, { $set: { isCurrent: false } });
    }
    const term = await Term.create({
      sessionId,
      name,
      startDate,
      endDate,
      nextResumptionDate: nextResumptionDate || '',
      isCurrent: Boolean(isCurrent),
    });
    res.status(201).json(term);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

classRouter.put('/terms/:id/activate', authenticate, authorize('admin'), async (req, res) => {
  try {
    await Term.updateMany({}, { $set: { isCurrent: false } });
    const term = await Term.findByIdAndUpdate(req.params.id, { $set: { isCurrent: true } }, { new: true });
    res.json(term);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export const subjectRouter = express.Router();

subjectRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'parent') {
      const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
      if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
      if (resolved.studentId) {
        const ward = await Student.findById(resolved.studentId).lean();
        if (ward?.classId) query.classes = ward.classId;
      } else {
        return res.json([]);
      }
    } else if (req.query.classId) {
      query.classes = req.query.classId;
    }
    const subjects = await Subject.find(query).populate('classes', 'name level').sort({ name: 1 }).lean();
    res.json(subjects);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

subjectRouter.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { name, code, department, level, description, classes } = req.body;
    if (!name || !code) return res.status(400).json({ error: 'Subject name and code are required' });
    const subject = await Subject.create({
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      department: department || 'General',
      level: level || 'both',
      description: description || '',
      classes: Array.isArray(classes) ? classes : [],
    });
    res.status(201).json(subject);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

subjectRouter.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const updated = await Subject.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

subjectRouter.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    await Subject.findByIdAndDelete(req.params.id);
    res.json({ message: 'Subject deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export const timetableRouter = express.Router();

timetableRouter.get('/', authenticate, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'student' && req.studentProfile) {
      query.classId = req.studentProfile.classId;
    } else if (req.user.role === 'parent') {
      const resolved = resolveParentStudentId(req.parentProfile, req.query.studentId);
      if (resolved.error) return res.status(resolved.errorStatus).json({ error: resolved.error });
      if (!resolved.studentId) return res.json([]);
      const ward = await Student.findById(resolved.studentId).lean();
      if (!ward?.classId) return res.json([]);
      query.classId = ward.classId;
    } else if (req.user.role === 'teacher' && req.teacherProfile && !req.query.classId) {
      query.teacherId = req.teacherProfile._id;
    } else if (req.query.classId) {
      query.classId = req.query.classId;
    }
    if (req.query.type) query.type = req.query.type;

    const entries = await Timetable.find(query)
      .populate('classId', 'name')
      .populate('armId', 'name')
      .populate('subjectId', 'name code')
      .populate('teacherId', 'fullName staffId')
      .lean();
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

timetableRouter.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { classId, armId, subjectId, teacherId, dayOfWeek, startTime, endTime, room, type } = req.body;
    if (!classId || !subjectId || !dayOfWeek || !startTime || !endTime) {
      return res.status(400).json({ error: 'Class, subject, day, start time, and end time are required' });
    }
    const currentSession = await AcademicSession.findOne({ isCurrent: true }).lean();
    const currentTerm = await Term.findOne({ isCurrent: true }).lean();
    const created = await Timetable.create({
      classId,
      armId: armId || null,
      subjectId,
      teacherId: teacherId || null,
      sessionId: currentSession?._id || null,
      termId: currentTerm?._id || null,
      dayOfWeek,
      startTime,
      endTime,
      room: room || 'Room 101',
      type: type || 'lesson',
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

timetableRouter.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    await Timetable.findByIdAndDelete(req.params.id);
    res.json({ message: 'Timetable entry removed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export const announcementRouter = express.Router();

announcementRouter.get('/', authenticate, async (req, res) => {
  try {
    const all = await Announcement.find().sort({ isPinned: -1, createdAt: -1 }).lean();
    let parentWardClassIds = null;
    if (req.user.role === 'parent' && req.parentProfile) {
      const wards = await Student.find({ _id: { $in: req.parentProfile.children || [] } })
        .select('classId')
        .lean();
      parentWardClassIds = new Set(wards.map((w) => String(w.classId)));
    }
    const filtered = all.filter((item) => {
      if (req.user.role === 'admin') return true;
      if (item.targetRole !== 'all' && item.targetRole !== req.user.role) return false;
      if (req.user.role === 'student' && item.targetClassId && req.studentProfile) {
        return String(item.targetClassId) === String(req.studentProfile.classId);
      }
      if (req.user.role === 'parent' && item.targetClassId && parentWardClassIds) {
        return parentWardClassIds.has(String(item.targetClassId));
      }
      return true;
    });
    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

announcementRouter.post('/', authenticate, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const { title, content, category, targetRole, targetClassId, eventDate, location, isPublic, isPinned } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });

    const created = await Announcement.create({
      title: String(title).trim(),
      content: String(content).trim(),
      category: category || 'general',
      targetRole: targetRole || 'all',
      targetClassId: targetClassId || null,
      eventDate: eventDate || '',
      location: location || '',
      authorId: req.user._id,
      isPublic: req.user.role === 'admin' ? Boolean(isPublic) : false,
      isPinned: Boolean(isPinned),
    });

    const targetRoles = targetRole === 'all' ? ['student', 'teacher', 'parent'] : [targetRole];
    for (const r of targetRoles) {
      await notifyUsers({
        role: r,
        title: `Announcement: ${created.title}`,
        message: created.content.slice(0, 140),
        type: 'announcement',
        link: '/portal/announcements',
      });
    }

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

announcementRouter.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    await Announcement.findByIdAndDelete(req.params.id);
    res.json({ message: 'Announcement deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export const notificationRouter = express.Router();

notificationRouter.get('/', authenticate, async (req, res) => {
  try {
    const items = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
    const unreadCount = items.filter((n) => !n.isRead).length;
    res.json({ notifications: items, unreadCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

notificationRouter.put('/read-all', authenticate, async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

notificationRouter.put('/:id/read', authenticate, async (req, res) => {
  try {
    const notif = await Notification.findById(req.params.id).lean();
    if (!notif || String(notif.userId) !== String(req.user._id)) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    const updated = await Notification.findByIdAndUpdate(req.params.id, { $set: { isRead: true } }, { new: true });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
