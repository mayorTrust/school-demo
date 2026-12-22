
import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import {
  AcademicSession,
  ClassModel,
  Enrollment,
  Parent,
  SchoolConfig,
  Student,
  Teacher,
  Term,
  User,
} from '../models/index.js';
import {
  authenticate,
  clearSessionCookie,
  setSessionCookie,
  signToken,
} from '../middleware/auth.js';
import { authLimiter } from '../middleware/security.js';
import { logAudit } from '../services/auditService.js';
import {
  computeAgeFromDob,
  deriveStudentNames,
  maybeGenerateInvoiceForNewStudent,
  normalizeTransportOption,
} from '../services/financeService.js';
import {
  finalizeUploadedFile,
  uploadMiddleware,
} from '../services/uploadService.js';

const router = express.Router();

async function buildUserSessionPayload(user) {
  let profile = null;

  if (user.role === 'student') {
    profile = await Student.findOne({ userId: user._id })
      .populate('classId', 'name level')
      .populate('armId', 'name')
      .populate('sessionId', 'name')
      .populate('currentTermId', 'name nextResumptionDate')
      .lean();
  } else if (user.role === 'teacher') {
    profile = await Teacher.findOne({ userId: user._id })
      .populate('assignedClasses', 'name level')
      .populate('assignedSubjects', 'name code department')
      .lean();
  } else if (user.role === 'parent') {
    const parentDoc = await Parent.findOne({ userId: user._id }).lean();

    if (parentDoc) {
      const childIds = parentDoc.children || [];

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

      profile = { ...parentDoc, children: hydratedChildren };
    }
  }

  return {
    user: {
      _id: user._id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      avatarUrl: user.avatarUrl || profile?.avatarUrl || '',
      phone: user.phone || '',
      isDemo: Boolean(user.isDemo),
    },
    profile,
  };
}

router.get('/bootstrap-status', async (_req, res) => {
  try {
    const config = await SchoolConfig.findOne({ key: 'default' }).lean();

    const realAdminCount = await User.countDocuments({
      role: 'admin',
      isDemo: false,
    });

    const envPasscodeConfigured = Boolean(env.ADMIN_BOOTSTRAP_PASSCODE);

    const adminClaimed = Boolean(
      config?.adminClaimed || realAdminCount > 0 || envPasscodeConfigured
    );

    res.json({
      adminClaimed,
      envPasscodeConfigured,
      demoSandboxEnabled: !env.IS_PROD,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/bootstrap-admin', authLimiter, async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password || String(password).length < 8) {
      return res.status(400).json({
        error:
          'Full name, valid email, and a password of at least 8 characters are required.',
      });
    }

    const config = await SchoolConfig.findOne({ key: 'default' }).lean();

    const realAdminCount = await User.countDocuments({
      role: 'admin',
      isDemo: false,
    });

    if (
      env.ADMIN_BOOTSTRAP_PASSCODE ||
      config?.adminClaimed ||
      realAdminCount > 0
    ) {
      return res.status(403).json({
        error: 'Administrator account has already been initialized.',
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail }).lean();

    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);

    const adminUser = await User.create({
      email: cleanEmail,
      passwordHash,
      fullName: String(fullName).trim(),
      role: 'admin',
      isActive: true,
      isDemo: false,
      lastLoginAt: new Date().toISOString(),
    });

    await SchoolConfig.findOneAndUpdate(
      { key: 'default' },
      { $set: { adminClaimed: true } },
      { upsert: true, new: true }
    );

    await logAudit({
      user: adminUser,
      action: 'BOOTSTRAP_ADMIN',
      resource: 'User',
      resourceId: adminUser._id,
      details: 'Initial administrator account claimed',
      req,
    });

    const token = signToken(adminUser);
    setSessionCookie(res, token);

    const payload = await buildUserSessionPayload(adminUser);

    res.status(201).json({ token, ...payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/register-student', authLimiter, async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      fullName,
      email,
      password,
      age,
      dateOfBirth,
      gender,
      classId,
      armId,
      transportationOption,
      guardianName,
      guardianPhone,
      address,
    } = req.body;

    const names = deriveStudentNames({ firstName, lastName, fullName });
    if (!names.firstName || !names.lastName) {
      return res.status(400).json({ error: 'First name and last name are required.' });
    }
    if (!email || !password || String(password).length < 8) {
      return res.status(400).json({ error: 'Valid email and a password of at least 8 characters are required.' });
    }
    if (!classId) {
      return res.status(400).json({ error: 'Please select your class.' });
    }

    const cls = await ClassModel.findById(classId).lean();
    if (!cls) {
      return res.status(400).json({ error: 'Selected class not found.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const parsedAge =
      age !== undefined && age !== '' && age !== null
        ? Math.max(4, Math.min(35, Number(age)))
        : computeAgeFromDob(dateOfBirth);
    const transportOpt = normalizeTransportOption(transportationOption);

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      email: cleanEmail,
      passwordHash,
      fullName: names.fullName,
      role: 'student',
      isActive: true,
      isDemo: false,
      lastLoginAt: new Date().toISOString(),
    });

    const [currentSession, currentTerm] = await Promise.all([
      AcademicSession.findOne({ isCurrent: true }).lean(),
      Term.findOne({ isCurrent: true }).lean(),
    ]);

    let studentId = `CRV-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    for (let i = 0; i < 5; i++) {
      const taken = await Student.findOne({ studentId }).lean();
      if (!taken) break;
      studentId = `CRV-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    }

    const student = await Student.create({
      userId: user._id,
      studentId,
      firstName: names.firstName,
      lastName: names.lastName,
      fullName: names.fullName,
      email: cleanEmail,
      gender: ['Male', 'Female', 'Other'].includes(gender) ? gender : 'Female',
      dateOfBirth: dateOfBirth || '',
      age: parsedAge,
      classId: cls._id,
      armId: armId || null,
      sessionId: currentSession?._id || null,
      currentTermId: currentTerm?._id || null,
      transportationOption: transportOpt,
      admissionDate: new Date().toISOString().slice(0, 10),
      address: address ? String(address).trim() : '',
      guardianName: guardianName ? String(guardianName).trim() : '',
      guardianPhone: guardianPhone ? String(guardianPhone).trim() : '',
      status: 'active',
      isDemo: false,
    });

    if (currentSession) {
      await Enrollment.create({
        studentId: student._id,
        classId: cls._id,
        armId: armId || null,
        sessionId: currentSession._id,
        termId: currentTerm?._id || null,
        status: 'enrolled',
      });
    }

    // If an active fee structure exists for this class in the active term, generate invoice
    await maybeGenerateInvoiceForNewStudent(student, user, req);

    await logAudit({
      user,
      action: 'STUDENT_SELF_REGISTER',
      resource: 'Student',
      resourceId: student._id,
      details: `${student.fullName} (${student.studentId}) registered for ${cls.name} · Transport: ${transportOpt}`,
      req,
    });

    const token = signToken(user);
    setSessionCookie(res, token);
    const payload = await buildUserSessionPayload(user);
    res.status(201).json({ token, ...payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { identifier, email, password } = req.body;

    const loginKey = String(identifier || email || '').trim();

    if (!loginKey || !password) {
      return res.status(400).json({
        error: 'Email or Student/Staff ID and password are required.',
      });
    }

    let user = await User.findOne({
      email: loginKey.toLowerCase(),
    }).lean();

    if (!user) {
      const stu = await Student.findOne({
        studentId: loginKey.toUpperCase(),
      }).lean();

      if (stu) {
        user = await User.findById(stu.userId).lean();
      }
    }

    if (!user) {
      const tch = await Teacher.findOne({
        staffId: loginKey.toUpperCase(),
      }).lean();

      if (tch) {
        user = await User.findById(tch.userId).lean();
      }
    }

    if (!user) {
      const par = await Parent.findOne({
        parentId: loginKey.toUpperCase(),
      }).lean();

      if (par) {
        user = await User.findById(par.userId).lean();
      }
    }

    let authenticated = false;

    if (user && user.isActive) {
      authenticated = await bcrypt.compare(
        String(password),
        user.passwordHash
      );
    } else if (
      env.ADMIN_BOOTSTRAP_PASSCODE &&
      loginKey.toLowerCase() === env.SCHOOL_DEFAULTS.email.toLowerCase() &&
      String(password) === env.ADMIN_BOOTSTRAP_PASSCODE
    ) {
      const existingAdmin = await User.findOne({
        role: 'admin',
        isDemo: false,
      }).lean();

      if (existingAdmin) {
        user = existingAdmin;
        authenticated = true;
      } else {
        const hash = await bcrypt.hash(String(password), 10);

        user = await User.create({
          email: env.SCHOOL_DEFAULTS.email.toLowerCase(),
          passwordHash: hash,
          fullName: 'School Administrator',
          role: 'admin',
          isActive: true,
          isDemo: false,
        });

        authenticated = true;
      }
    }

    if (!authenticated || !user) {
      return res.status(401).json({
        error: 'Invalid credentials or inactive account.',
      });
    }

    await User.findByIdAndUpdate(user._id, {
      $set: { lastLoginAt: new Date().toISOString() },
    });

    const token = signToken(user);
    setSessionCookie(res, token);

    const payload = await buildUserSessionPayload(user);

    res.json({ token, ...payload });
  } catch (err) {
    console.error('Login error:', err);

    res.status(500).json({
      error: err.message,
    });
  }
});

router.post('/demo-login', authLimiter, async (req, res) => {
  try {
    if (env.IS_PROD) {
      return res.status(403).json({
        error: 'Demo sandbox login is disabled in production.',
      });
    }

    const { role } = req.body;

    if (!['student', 'teacher', 'parent', 'admin'].includes(role)) {
      return res.status(400).json({
        error: 'Invalid demo role requested.',
      });
    }

    const demoUser = await User.findOne({
      role,
      isDemo: true,
      isActive: true,
    }).lean();

    if (!demoUser) {
      return res.status(404).json({
        error: `No active demo ${role} account found.`,
      });
    }

    await User.findByIdAndUpdate(demoUser._id, {
      $set: { lastLoginAt: new Date().toISOString() },
    });

    const token = signToken(demoUser);
    setSessionCookie(res, token);

    const payload = await buildUserSessionPayload(demoUser);

    res.json({ token, ...payload });
  } catch (err) {
    res.status(500).json({
      error: err.message,
    });
  }
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ message: 'Signed out successfully' });
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const payload = await buildUserSessionPayload(req.user);
    const token = signToken(req.user);

    res.json({ token, ...payload });
  } catch (err) {
    res.status(500).json({
      error: err.message,
    });
  }
});

router.put(
  '/profile',
  authenticate,
  uploadMiddleware.single('avatar'),
  async (req, res) => {
    try {
      const {
        fullName,
        firstName,
        lastName,
        phone,
        address,
        age,
        dateOfBirth,
        transportationOption,
        guardianName,
        guardianPhone,
        classId,
      } = req.body;
      const updates = {};

      const derived =
        req.user.role === 'student'
          ? deriveStudentNames({ firstName, lastName, fullName })
          : { fullName: fullName ? String(fullName).trim() : '' };

      if (derived.fullName) {
        updates.fullName = derived.fullName;
      }

      if (phone !== undefined) {
        updates.phone = String(phone).trim();
      }

      if (req.file) {
        const uploaded = await finalizeUploadedFile(req.file);

        if (uploaded?.url) {
          updates.avatarUrl = uploaded.url;
        }
      }

      const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { $set: updates },
        { new: true }
      )
        .select('-passwordHash')
        .lean();

      if (req.user.role === 'student' && req.studentProfile) {
        const stuUpdates = {};

        if (derived.firstName) stuUpdates.firstName = derived.firstName;
        if (derived.lastName) stuUpdates.lastName = derived.lastName;
        if (updates.fullName) {
          stuUpdates.fullName = updates.fullName;
        }

        if (updates.avatarUrl) {
          stuUpdates.avatarUrl = updates.avatarUrl;
        }

        if (address !== undefined) {
          stuUpdates.address = String(address).trim();
        }

        if (age !== undefined && age !== '' && age !== null) {
          const nAge = Number(age);
          if (Number.isFinite(nAge) && nAge >= 4 && nAge <= 35) stuUpdates.age = nAge;
        }
        if (dateOfBirth !== undefined && dateOfBirth) {
          stuUpdates.dateOfBirth = String(dateOfBirth);
          if (stuUpdates.age === undefined && !req.studentProfile.age) {
            stuUpdates.age = computeAgeFromDob(dateOfBirth);
          }
        }
        if (transportationOption !== undefined) {
          stuUpdates.transportationOption = normalizeTransportOption(transportationOption);
        }
        if (guardianName !== undefined) {
          stuUpdates.guardianName = String(guardianName).trim();
        }
        if (guardianPhone !== undefined) {
          stuUpdates.guardianPhone = String(guardianPhone).trim();
        }
        // Only allow student onboarding to set classId if it is not yet assigned
        if (classId && !req.studentProfile.classId) {
          stuUpdates.classId = classId;
        }

        await Student.findByIdAndUpdate(
          req.studentProfile._id,
          { $set: stuUpdates }
        );
      } else if (req.user.role === 'teacher' && req.teacherProfile) {
        const tchUpdates = {};

        if (updates.fullName) {
          tchUpdates.fullName = updates.fullName;
        }

        if (phone !== undefined) {
          tchUpdates.phone = updates.phone;
        }

        if (updates.avatarUrl) {
          tchUpdates.avatarUrl = updates.avatarUrl;
        }

        await Teacher.findByIdAndUpdate(
          req.teacherProfile._id,
          { $set: tchUpdates }
        );
      } else if (req.user.role === 'parent' && req.parentProfile) {
        const parUpdates = {};

        if (updates.fullName) {
          parUpdates.fullName = updates.fullName;
        }

        if (phone !== undefined) {
          parUpdates.phone = updates.phone;
        }

        if (updates.avatarUrl) {
          parUpdates.avatarUrl = updates.avatarUrl;
        }

        if (address !== undefined) {
          parUpdates.address = String(address).trim();
        }

        await Parent.findByIdAndUpdate(
          req.parentProfile._id,
          { $set: parUpdates }
        );
      }

      const payload = await buildUserSessionPayload(updatedUser);

      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err.message,
      });
    }
  }
);

router.put('/password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!newPassword || String(newPassword).length < 8) {
      return res.status(400).json({
        error: 'New password must be at least 8 characters long.',
      });
    }

    const user = await User.findById(req.user._id).lean();

    if (!user.isDemo) {
      const matches = await bcrypt.compare(
        String(currentPassword || ''),
        user.passwordHash
      );

      if (!matches) {
        return res.status(400).json({
          error: 'Current password is incorrect.',
        });
      }
    }

    const newHash = await bcrypt.hash(String(newPassword), 10);

    await User.findByIdAndUpdate(req.user._id, {
      $set: { passwordHash: newHash },
    });

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({
      error: err.message,
    });
  }
});

export default router;
