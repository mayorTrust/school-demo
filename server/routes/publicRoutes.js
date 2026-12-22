import express from 'express';
import crypto from 'crypto';
import {
  AcademicSession,
  AdmissionApplication,
  Announcement,
  ClassArm,
  ClassModel,
  ContactInquiry,
  Student,
  Subject,
  Teacher,
  Term,
} from '../models/index.js';
import { getSchoolConfigDoc } from '../services/gradingService.js';
import { finalizeUploadedFile, uploadMiddleware } from '../services/uploadService.js';
import { notifyUsers } from '../services/notificationService.js';
import { sendEmail } from '../services/emailService.js';

const router = express.Router();

router.get('/overview', async (_req, res) => {
  try {
    const [config, classes, arms, subjects, announcements, currentSession, currentTerm, studentCount, teacherCount] =
      await Promise.all([
        getSchoolConfigDoc(),
        ClassModel.find().sort({ order: 1 }).lean(),
        ClassArm.find().lean(),
        Subject.find().sort({ name: 1 }).lean(),
        Announcement.find({ isPublic: true }).sort({ isPinned: -1, createdAt: -1 }).limit(12).lean(),
        AcademicSession.findOne({ isCurrent: true }).lean(),
        Term.findOne({ isCurrent: true }).lean(),
        Student.countDocuments({ status: 'active' }),
        Teacher.countDocuments({ isActive: true }),
      ]);

    res.json({
      config,
      classes,
      arms,
      subjects,
      announcements,
      currentSession,
      currentTerm,
      stats: {
        students: studentCount,
        teachers: teacherCount,
        classes: classes.length,
        subjects: subjects.length,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load school information', detail: err.message });
  }
});

router.post('/admissions/apply', uploadMiddleware.single('document'), async (req, res) => {
  try {
    const {
      applicantName,
      dateOfBirth,
      gender,
      applyingClass,
      guardianName,
      guardianEmail,
      guardianPhone,
      previousSchool,
      stateOfOrigin,
      statement,
    } = req.body;

    if (!applicantName || !dateOfBirth || !applyingClass || !guardianName || !guardianEmail || !guardianPhone) {
      return res.status(400).json({ error: 'Please complete all required applicant and guardian fields.' });
    }

    const uploaded = await finalizeUploadedFile(req.file);
    const applicationNumber = `ADM-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

    const appDoc = await AdmissionApplication.create({
      applicationNumber,
      applicantName: String(applicantName).trim(),
      dateOfBirth: String(dateOfBirth),
      gender: gender || 'Female',
      applyingClass: String(applyingClass),
      guardianName: String(guardianName).trim(),
      guardianEmail: String(guardianEmail).trim().toLowerCase(),
      guardianPhone: String(guardianPhone).trim(),
      previousSchool: previousSchool || '',
      stateOfOrigin: stateOfOrigin ? String(stateOfOrigin).trim() : '',
      statement: statement || '',
      documentUrl: uploaded?.url || '',
      documentName: uploaded?.fileName || '',
      status: 'pending',
    });

    await notifyUsers({
      role: 'admin',
      title: `New Admission Application (${applicationNumber})`,
      message: `${applicantName} applied for admission into ${applyingClass}.`,
      type: 'admissions',
      link: '/portal/admin/admissions',
    });

    sendEmail({
      to: guardianEmail,
      subject: `Crestview Academy Application Received (${applicationNumber})`,
      text: `Dear ${guardianName},\n\nWe have received the admission application for ${applicantName} (${applyingClass}). Track status using Reference Number: ${applicationNumber}.\n\nCrestview Academy Admissions`,
    }).catch(() => {});

    res.status(201).json({
      applicationNumber: appDoc.applicationNumber,
      status: appDoc.status,
      applicantName: appDoc.applicantName,
      applyingClass: appDoc.applyingClass,
      createdAt: appDoc.createdAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Unable to submit admission application' });
  }
});

router.get('/admissions/status/:applicationNumber', async (req, res) => {
  try {
    const ref = String(req.params.applicationNumber || '').trim().toUpperCase();
    if (!ref) return res.status(400).json({ error: 'Application reference number is required' });
    const appDoc = await AdmissionApplication.findOne({ applicationNumber: ref }).lean();
    if (!appDoc) return res.status(404).json({ error: 'No application found with that reference number' });
    res.json({
      applicationNumber: appDoc.applicationNumber,
      applicantName: appDoc.applicantName,
      applyingClass: appDoc.applyingClass,
      status: appDoc.status,
      notes: appDoc.notes || '',
      createdAt: appDoc.createdAt,
      updatedAt: appDoc.updatedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/contact', async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ error: 'Name, email, subject, and message are required.' });
    }
    const inquiry = await ContactInquiry.create({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      phone: phone ? String(phone).trim() : '',
      subject: String(subject).trim(),
      message: String(message).trim(),
      status: 'new',
    });
    await notifyUsers({
      role: 'admin',
      title: 'New Contact / Admissions Inquiry',
      message: `${name} sent a message regarding "${subject}".`,
      type: 'inquiry',
      link: '/portal/admin/admissions',
    });
    res.status(201).json({ id: inquiry._id, message: 'Thank you. Our school office has received your inquiry.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
