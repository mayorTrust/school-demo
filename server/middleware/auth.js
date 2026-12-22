import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Parent, Student, Teacher, User } from '../models/index.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      email: user.email,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function parseCookies(cookieHeader = '') {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      out[key] = val;
    }
  }
  return out;
}

export async function authenticate(req, res, next) {
  try {
    let token = '';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.headers.cookie) {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies.crv_session) token = cookies.crv_session;
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(decoded.sub).select('-passwordHash').lean();
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Account inactive or not found' });
    }

    req.user = user;
    if (user.role === 'student') {
      req.studentProfile = await Student.findOne({ userId: user._id }).lean();
    } else if (user.role === 'teacher') {
      req.teacherProfile = await Teacher.findOne({ userId: user._id }).lean();
    } else if (user.role === 'parent') {
      req.parentProfile = await Parent.findOne({ userId: user._id }).lean();
    }
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' });
    }
    next();
  };
}

export function canTeacherAccess(teacherProfile, { classId = null, subjectId = null }) {
  if (!teacherProfile) return false;
  const classes = (teacherProfile.assignedClasses || []).map(String);
  const subjects = (teacherProfile.assignedSubjects || []).map(String);
  if (classId && !classes.includes(String(classId))) return false;
  if (subjectId && !subjects.includes(String(subjectId))) return false;
  return true;
}

export function canParentAccessStudent(parentProfile, studentId) {
  if (!parentProfile || !studentId) return false;
  const children = (parentProfile.children || []).map(String);
  return children.includes(String(studentId));
}

export function resolveParentStudentId(parentProfile, requestedStudentId) {
  const children = (parentProfile?.children || []).map(String);
  if (!parentProfile) {
    return { errorStatus: 404, error: 'Parent profile not found' };
  }
  if (requestedStudentId) {
    if (!children.includes(String(requestedStudentId))) {
      return { errorStatus: 403, error: 'Access denied: student is not linked to your parent account' };
    }
    return { studentId: String(requestedStudentId) };
  }
  if (children.length === 0) {
    return { studentId: null };
  }
  return { studentId: children[0] };
}

export function setSessionCookie(res, token) {
  res.cookie('crv_session', token, {
    httpOnly: true,
    secure: env.IS_PROD,
    sameSite: env.IS_PROD ? 'none' : 'lax',
    ...(env.IS_PROD ? { partitioned: true } : {}),
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie('crv_session', {
    httpOnly: true,
    secure: env.IS_PROD,
    sameSite: env.IS_PROD ? 'none' : 'lax',
    ...(env.IS_PROD ? { partitioned: true } : {}),
    path: '/',
  });
}
