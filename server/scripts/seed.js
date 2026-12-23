import dns from 'node:dns';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, isMongoConnected } from '../db/connect.js';
import { resetLocalDatabase } from '../db/localEngine.js';
import {
  AcademicSession,
  ActivityLog,
  AdmissionApplication,
  Announcement,
  Answer,
  Assessment,
  Assignment,
  AssignmentSubmission,
  Attendance,
  ClassArm,
  ClassModel,
  ContactInquiry,
  Enrollment,
  Examination,
  ExaminationAttempt,
  FeeStructure,
  Invoice,
  LearningMaterial,
  Notification,
  Parent,
  Payment,
  Question,
  Receipt,
  ReportCard,
  Result,
  SchoolConfig,
  Student,
  StudentFeeAdjustment,
  Subject,
  Teacher,
  Term,
  Timetable,
  TransportationConfig,
  User,
} from '../models/index.js';
import { computeGrade, DEFAULT_GRADING_SCALE, generateClassReportCards } from '../services/gradingService.js';
import {
  computeAgeFromDob,
  createOrRefreshStudentInvoice,
  deriveStudentNames,
  recordPaymentAndGenerateReceipt,
  reversePaymentTransaction,
  roundMoney,
} from '../services/financeService.js';

if (env.MONGODB_URI) {
  try {
    dns.setServers(['8.8.8.8', '8.8.4.4']);
  } catch {
    // Keep system DNS if custom servers cannot be configured.
  }
}

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Crestview@2026';
let cachedPasswordHash = null;
function getDemoPasswordHash() {
  if (!cachedPasswordHash) {
    cachedPasswordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  }
  return cachedPasswordHash;
}

const SCHOOL_DATES_NOV_2026 = [
  '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06',
  '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13',
  '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20',
];

const HISTORICAL_DATES_JUN_2026 = [
  '2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05',
  '2026-06-08', '2026-06-09', '2026-06-10', '2026-06-11', '2026-06-12',
];

const ALL_MODELS_FOR_RESET = [
  ActivityLog,
  Receipt,
  Payment,
  Invoice,
  StudentFeeAdjustment,
  TransportationConfig,
  FeeStructure,
  ContactInquiry,
  AdmissionApplication,
  Notification,
  Announcement,
  LearningMaterial,
  Timetable,
  ReportCard,
  Result,
  Assessment,
  AssignmentSubmission,
  Assignment,
  Answer,
  ExaminationAttempt,
  Question,
  Examination,
  Attendance,
  Enrollment,
  Parent,
  Student,
  Teacher,
  Subject,
  ClassArm,
  ClassModel,
  Term,
  AcademicSession,
  SchoolConfig,
  User,
];

function deterministicOffset(str, mod) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h % mod;
}

async function getOrCreateUser({ email, fullName, role, phone = '', isDemo = true }) {
  const normalized = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalized }).lean();
  if (existing) return existing;
  return User.create({
    email: normalized,
    passwordHash: getDemoPasswordHash(),
    fullName,
    role,
    phone,
    isActive: true,
    isDemo,
  });
}

async function ensureSchoolFoundation() {
  const existingConfig = await SchoolConfig.findOne({ key: 'default' }).lean();
  const defaultCalendar = [
    { title: 'First Term Resumption & Orientation', date: '2026-09-07', category: 'Term Date' },
    { title: 'Independence Day (Public Holiday)', date: '2026-10-01', category: 'Public Holiday' },
    { title: 'Mid-Term Tests & CA Week', date: '2026-10-19', category: 'Examination' },
    { title: 'Mid-Term Break', date: '2026-10-29', category: 'Term Date' },
    { title: 'Inter-House Sports Competition', date: '2026-11-14', category: 'School Life' },
    { title: 'First Term PTA Open Day', date: '2026-11-28', category: 'School Life' },
    { title: 'First Term Examinations Begin', date: '2026-12-07', category: 'Examination' },
    { title: 'Founders\' Day & Speech and Prize-Giving Day', date: '2026-12-12', category: 'School Life' },
    { title: 'First Term Closing & Report Cards', date: '2026-12-18', category: 'Term Date' },
    { title: 'Second Term Resumption', date: '2027-01-11', category: 'Term Date' },
  ];

  if (!existingConfig) {
    await SchoolConfig.create({
      key: 'default',
      schoolName: env.SCHOOL_DEFAULTS.schoolName,
      motto: env.SCHOOL_DEFAULTS.motto,
      email: env.SCHOOL_DEFAULTS.email,
      phone: env.SCHOOL_DEFAULTS.phone,
      address: env.SCHOOL_DEFAULTS.address,
      principalName: 'Mr. Justice Chukwuonye',
      principalTitle: 'Principal',
      principalMessage:
        'At Crestview Academy, we raise young Nigerians who are academically strong, well-disciplined and ready to lead. With dedicated teachers, a safe learning environment and our online portal, parents can follow their child\'s progress every term while we prepare students for the BECE, WAEC and NECO examinations with confidence.',
      showClassPosition: true,
      nextResumptionDate: '2027-01-11',
      gradingScale: DEFAULT_GRADING_SCALE,
      academicCalendar: defaultCalendar,
      demoSeeded: true,
    });
  } else {
    const patch = {};
    if (!existingConfig.demoSeeded) patch.demoSeeded = true;
    if (!Array.isArray(existingConfig.academicCalendar) || existingConfig.academicCalendar.length < defaultCalendar.length) {
      patch.academicCalendar = defaultCalendar;
    }
    if (Object.keys(patch).length > 0) {
      await SchoolConfig.findByIdAndUpdate(existingConfig._id, { $set: patch });
    }
  }

  // Sessions
  let prevSession = await AcademicSession.findOne({ name: '2025/2026' }).lean();
  if (!prevSession) {
    prevSession = await AcademicSession.create({
      name: '2025/2026',
      startDate: '2025-09-08',
      endDate: '2026-07-17',
      isCurrent: false,
    });
  }

  let currentSession = await AcademicSession.findOne({ name: '2026/2027' }).lean();
  if (!currentSession) {
    currentSession = await AcademicSession.create({
      name: '2026/2027',
      startDate: '2026-09-07',
      endDate: '2027-07-16',
      isCurrent: true,
    });
  }

  // Terms
  let prevTerm = await Term.findOne({ sessionId: prevSession._id, name: 'Third Term' }).lean();
  if (!prevTerm) {
    prevTerm = await Term.create({
      sessionId: prevSession._id,
      name: 'Third Term',
      startDate: '2026-04-20',
      endDate: '2026-07-17',
      nextResumptionDate: '2026-09-07',
      isCurrent: false,
    });
  }

  let currentTerm = await Term.findOne({ sessionId: currentSession._id, name: 'First Term' }).lean();
  if (!currentTerm) {
    currentTerm = await Term.create({
      sessionId: currentSession._id,
      name: 'First Term',
      startDate: '2026-09-07',
      endDate: '2026-12-18',
      nextResumptionDate: '2027-01-11',
      isCurrent: true,
    });
  }

  let nextTerm = await Term.findOne({ sessionId: currentSession._id, name: 'Second Term' }).lean();
  if (!nextTerm) {
    nextTerm = await Term.create({
      sessionId: currentSession._id,
      name: 'Second Term',
      startDate: '2027-01-11',
      endDate: '2027-04-02',
      nextResumptionDate: '2027-04-26',
      isCurrent: false,
    });
  }

  // Classes & Arms
  const classDefs = [
    { name: 'JSS 1', level: 'junior', order: 1, description: 'Basic 7 · Junior Secondary School 1' },
    { name: 'JSS 2', level: 'junior', order: 2, description: 'Basic 8 · Junior Secondary School 2' },
    { name: 'JSS 3', level: 'junior', order: 3, description: 'Basic 9 · BECE Preparation' },
    { name: 'SSS 1', level: 'senior', order: 4, description: 'Senior Secondary School 1' },
    { name: 'SSS 2', level: 'senior', order: 5, description: 'Senior Secondary School 2 · Science, Arts & Commercial tracks' },
    { name: 'SSS 3', level: 'senior', order: 6, description: 'Senior Secondary School 3 · WAEC & NECO (SSCE) Preparation' },
  ];

  const classes = {};
  const arms = {};
  for (const cd of classDefs) {
    let cls = await ClassModel.findOne({ name: cd.name }).lean();
    if (!cls) {
      cls = await ClassModel.create(cd);
    }
    classes[cd.name] = cls;

    for (const armName of ['A', 'B']) {
      let arm = await ClassArm.findOne({ classId: cls._id, name: armName }).lean();
      if (!arm) {
        arm = await ClassArm.create({ name: armName, classId: cls._id, capacity: 32 });
      }
      arms[`${cd.name}-${armName}`] = arm;
    }
  }

  const allClassIds = Object.values(classes).map((c) => c._id);
  const seniorClassIds = [classes['SSS 1']._id, classes['SSS 2']._id, classes['SSS 3']._id];
  const juniorClassIds = [classes['JSS 1']._id, classes['JSS 2']._id, classes['JSS 3']._id];

  // Subjects (25 Nigerian secondary school subjects)
  const subjectDefs = [
    { name: 'Mathematics', code: 'MTH', department: 'Mathematics', level: 'both', classes: allClassIds, description: 'Number and numeration, algebra, geometry, trigonometry, statistics and everyday problem solving.' },
    { name: 'English Language', code: 'ENG', department: 'Languages & Literature', level: 'both', classes: allClassIds, description: 'Comprehension, grammar, essay and letter writing, summary, oral English and speech work.' },
    { name: 'Basic Science', code: 'BSC', department: 'Sciences', level: 'junior', classes: juniorClassIds, description: 'Living things, matter, energy and the environment: the foundation for Physics, Chemistry and Biology.' },
    { name: 'Basic Technology', code: 'BST', department: 'Technology & Vocational', level: 'junior', classes: juniorClassIds, description: 'Woodwork, metalwork, technical drawing, tools and safety in the workshop.' },
    { name: 'Social Studies', code: 'SOS', department: 'Humanities & Social Sciences', level: 'junior', classes: juniorClassIds, description: 'Family, community, culture, citizenship and Nigeria\'s place in Africa and the world.' },
    { name: 'Business Studies', code: 'BUS', department: 'Commercial', level: 'junior', classes: juniorClassIds, description: 'Office practice, book-keeping, commerce and keyboarding for young entrepreneurs.' },
    { name: 'Cultural & Creative Arts', code: 'CCA', department: 'Sports & Arts', level: 'junior', classes: juniorClassIds, description: 'Drawing, painting, music, drama and traditional crafts from across Nigeria.' },
    { name: 'Civic Education', code: 'CIV', department: 'Humanities & Social Sciences', level: 'both', classes: allClassIds, description: 'Citizenship, the Nigerian Constitution, human rights, national values and good governance.' },
    { name: 'Computer Studies (ICT)', code: 'CSC', department: 'Technology & Vocational', level: 'both', classes: allClassIds, description: 'Computer basics, word processing, spreadsheets, internet safety and introductory programming.' },
    { name: 'Nigerian Language', code: 'NGL', department: 'Languages & Literature', level: 'both', classes: allClassIds, description: 'Yoruba, Igbo or Hausa: speaking, reading, writing, proverbs and culture.' },
    { name: 'French', code: 'FRN', department: 'Languages & Literature', level: 'both', classes: allClassIds, description: 'Everyday French conversation, reading and writing.' },
    { name: 'Agricultural Science', code: 'AGS', department: 'Sciences', level: 'both', classes: allClassIds, description: 'Crop and animal production, soil, farm tools and the school farm practical.' },
    { name: 'Physical & Health Education', code: 'PHE', department: 'Sports & Arts', level: 'both', classes: allClassIds, description: 'Athletics, football, volleyball, first aid and healthy living.' },
    { name: 'Christian Religious Studies', code: 'CRS', department: 'Religious & Moral Studies', level: 'both', classes: allClassIds, description: 'The Bible, Christian living and moral values (offered alongside Islamic Religious Studies).' },
    { name: 'Islamic Religious Studies', code: 'IRS', department: 'Religious & Moral Studies', level: 'both', classes: allClassIds, description: 'The Qur\'an, Hadith, Islamic living and moral values (offered alongside Christian Religious Studies).' },
    { name: 'Physics', code: 'PHY', department: 'Sciences', level: 'senior', classes: seniorClassIds, description: 'Mechanics, heat, light, electricity, magnetism and practical physics for WAEC and NECO.' },
    { name: 'Chemistry', code: 'CHM', department: 'Sciences', level: 'senior', classes: seniorClassIds, description: 'Atomic structure, bonding, acids and bases, organic chemistry and laboratory practical.' },
    { name: 'Biology', code: 'BIO', department: 'Sciences', level: 'senior', classes: seniorClassIds, description: 'Cell biology, genetics, ecology, nutrition and human body systems.' },
    { name: 'Further Mathematics', code: 'FMT', department: 'Mathematics', level: 'senior', classes: seniorClassIds, description: 'Extra topics in algebra, calculus, vectors and statistics for science students.' },
    { name: 'Economics', code: 'ECN', department: 'Humanities & Social Sciences', level: 'senior', classes: seniorClassIds, description: 'Demand and supply, production, money and banking, and the Nigerian economy.' },
    { name: 'Government', code: 'GOV', department: 'Humanities & Social Sciences', level: 'senior', classes: seniorClassIds, description: 'Political ideas, the Nigerian political system, elections and international organisations.' },
    { name: 'Geography', code: 'GEO', department: 'Humanities & Social Sciences', level: 'senior', classes: seniorClassIds, description: 'Map reading, weather and climate, resources and the geography of Nigeria and West Africa.' },
    { name: 'Literature in English', code: 'LIT', department: 'Languages & Literature', level: 'senior', classes: seniorClassIds, description: 'Prose, drama and poetry, including African and Nigerian set texts for WAEC and NECO.' },
    { name: 'Financial Accounting', code: 'ACC', department: 'Commercial', level: 'senior', classes: seniorClassIds, description: 'Book-keeping, ledgers, trial balance and final accounts for business students.' },
    { name: 'Commerce', code: 'COM', department: 'Commercial', level: 'senior', classes: seniorClassIds, description: 'Trade, banking, insurance, transport and marketing in Nigeria and West Africa.' },
  ];

  const subjects = {};
  for (const sd of subjectDefs) {
    let subj = await Subject.findOne({ code: sd.code }).lean();
    if (!subj) {
      subj = await Subject.create(sd);
    }
    subjects[sd.code] = subj;
  }

  return { prevSession, currentSession, prevTerm, currentTerm, nextTerm, classes, arms, subjects };
}

async function ensureDemoUsersAndPeople(ctx) {
  const { prevSession, currentSession, prevTerm, currentTerm, classes, arms, subjects } = ctx;

  // Demo Admin User (keep email exact for demo-login compatibility)
  const adminUser = await getOrCreateUser({
    email: 'admin.demo@crestview.sch.ng',
    fullName: 'Mrs. Folasade Adebayo (Demo Admin)',
    role: 'admin',
    phone: '+234 803 100 0001',
    isDemo: true,
  });

  // 10 Teachers across departments (original 3 kept first)
  const teacherDefs = [
    {
      email: 'd.okafor@crestview.sch.ng',
      fullName: 'Mr. Daniel Okafor',
      staffId: 'STF-2021-008',
      department: 'Sciences',
      qualification: 'B.Sc. (Ed) Physics, M.Ed.',
      phone: '+234 803 555 0121',
      classNames: ['SSS 1', 'SSS 2', 'SSS 3'],
      subjectCodes: ['PHY', 'MTH', 'CHM'],
      classTeacherOf: 'SSS 2-A',
    },
    {
      email: 'b.ogunleye@crestview.sch.ng',
      fullName: 'Mrs. Bukola Ogunleye',
      staffId: 'STF-2022-014',
      department: 'Languages & Humanities',
      qualification: 'B.A. (Ed) English, M.Ed.',
      phone: '+234 806 555 0132',
      classNames: ['JSS 2', 'SSS 1', 'SSS 2'],
      subjectCodes: ['ENG', 'LIT', 'CIV'],
      classTeacherOf: 'SSS 1-A',
    },
    {
      email: 's.adeyemi@crestview.sch.ng',
      fullName: 'Mr. Samuel Adeyemi',
      staffId: 'STF-2020-003',
      department: 'Technology & Commerce',
      qualification: 'B.Sc. Computer Science, PGDE',
      phone: '+234 802 555 0145',
      classNames: ['JSS 2', 'JSS 3', 'SSS 2'],
      subjectCodes: ['CSC', 'ECN', 'BIO'],
      classTeacherOf: 'JSS 2-A',
    },
    {
      email: 'a.ibrahim@crestview.sch.ng',
      fullName: 'Mallam Abdullahi Ibrahim',
      staffId: 'STF-2019-002',
      department: 'Mathematics',
      qualification: 'B.Sc. Mathematics, M.Sc.',
      phone: '+234 805 555 0154',
      classNames: ['JSS 1', 'JSS 2', 'JSS 3'],
      subjectCodes: ['MTH', 'FMT'],
      classTeacherOf: 'JSS 1-A',
    },
    {
      email: 'c.nwankwo@crestview.sch.ng',
      fullName: 'Mrs. Chioma Nwankwo',
      staffId: 'STF-2021-011',
      department: 'Sciences',
      qualification: 'B.Sc. Chemistry, PGDE',
      phone: '+234 809 555 0163',
      classNames: ['SSS 1', 'SSS 2', 'SSS 3'],
      subjectCodes: ['CHM', 'BSC'],
      classTeacherOf: 'SSS 3-A',
    },
    {
      email: 't.bakare@crestview.sch.ng',
      fullName: 'Mr. Tayo Bakare',
      staffId: 'STF-2022-019',
      department: 'Humanities & Social Sciences',
      qualification: 'B.Sc. Economics, M.Sc.',
      phone: '+234 807 555 0172',
      classNames: ['JSS 1', 'JSS 3', 'SSS 2', 'SSS 3'],
      subjectCodes: ['SOS', 'GOV', 'ECN', 'GEO'],
      classTeacherOf: 'JSS 3-A',
    },
    {
      email: 'h.yusuf@crestview.sch.ng',
      fullName: 'Mrs. Halima Yusuf',
      staffId: 'STF-2023-022',
      department: 'Languages & Literature',
      qualification: 'B.A. English & French, PGDE',
      phone: '+234 810 555 0181',
      classNames: ['JSS 1', 'JSS 2', 'JSS 3'],
      subjectCodes: ['ENG', 'FRN', 'NGL'],
      classTeacherOf: 'JSS 1-B',
    },
    {
      email: 'e.akpan@crestview.sch.ng',
      fullName: 'Mr. Emmanuel Akpan',
      staffId: 'STF-2020-007',
      department: 'Commercial',
      qualification: 'B.Sc. Accounting, ACA',
      phone: '+234 813 555 0190',
      classNames: ['JSS 2', 'JSS 3', 'SSS 1', 'SSS 3'],
      subjectCodes: ['BUS', 'ACC', 'COM'],
      classTeacherOf: 'SSS 2-B',
    },
    {
      email: 'f.adegoke@crestview.sch.ng',
      fullName: 'Miss Funmilayo Adegoke',
      staffId: 'STF-2024-028',
      department: 'Sciences',
      qualification: 'B.Sc. (Ed) Biology',
      phone: '+234 814 555 0209',
      classNames: ['JSS 1', 'JSS 3', 'SSS 1', 'SSS 2'],
      subjectCodes: ['BIO', 'AGS', 'BSC'],
      classTeacherOf: 'JSS 2-B',
    },
    {
      email: 'k.onwuka@crestview.sch.ng',
      fullName: 'Mr. Kelechi Onwuka',
      staffId: 'STF-2023-025',
      department: 'Sports & Arts',
      qualification: 'B.Ed. Physical & Health Education',
      phone: '+234 816 555 0218',
      classNames: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1'],
      subjectCodes: ['PHE', 'CCA', 'BST'],
      classTeacherOf: 'JSS 3-B',
      isActive: true,
    },
  ];

  const teachers = [];
  const teacherByStaffId = {};
  for (const td of teacherDefs) {
    const tUser = await getOrCreateUser({
      email: td.email,
      fullName: td.fullName,
      role: 'teacher',
      phone: td.phone,
      isDemo: true,
    });
    let tDoc = await Teacher.findOne({ staffId: td.staffId }).lean();
    if (!tDoc) {
      tDoc = await Teacher.create({
        userId: tUser._id,
        staffId: td.staffId,
        fullName: td.fullName,
        email: td.email,
        department: td.department,
        qualification: td.qualification,
        assignedClasses: td.classNames.map((n) => classes[n]._id),
        assignedSubjects: td.subjectCodes.map((c) => subjects[c]._id),
        phone: td.phone,
        isActive: td.isActive !== false,
        isDemo: true,
      });
    }
    if (td.classTeacherOf && arms[td.classTeacherOf] && !arms[td.classTeacherOf].classTeacherId) {
      await ClassArm.findByIdAndUpdate(arms[td.classTeacherOf]._id, {
        $set: { classTeacherId: tDoc._id },
      });
      arms[td.classTeacherOf].classTeacherId = tDoc._id;
    }
    const entry = { user: tUser, profile: tDoc, def: td };
    teachers.push(entry);
    teacherByStaffId[td.staffId] = entry;
  }

  // Assign remaining B arms so every arm has a class teacher
  const extraArmAssignments = [
    ['SSS 1-B', 'STF-2023-022'],
    ['SSS 3-B', 'STF-2020-007'],
  ];
  for (const [armKey, staffId] of extraArmAssignments) {
    if (arms[armKey] && teacherByStaffId[staffId] && !arms[armKey].classTeacherId) {
      await ClassArm.findByIdAndUpdate(arms[armKey]._id, {
        $set: { classTeacherId: teacherByStaffId[staffId].profile._id },
      });
    }
  }

  // 42 Students across JSS 1–3 and SSS 1–3 (both A and B arms)
  // Original 7 students are kept exact for login/doc compatibility.
  const studentDefs = [
    // SSS 2 (8 students: 5 A, 3 B)
    { studentId: 'CRV-2026-0142', fullName: 'Amara Nwosu', email: 'amara.nwosu@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2009-08-19', classKey: 'SSS 2', armKey: 'SSS 2-A', admissionDate: '2022-09-12', guardianName: 'Mrs. Ngozi Nwosu', guardianPhone: '+234 803 741 2201', address: '42 Allen Avenue, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0143', fullName: 'Tunde Balogun', email: 'tunde.balogun@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2009-11-03', classKey: 'SSS 2', armKey: 'SSS 2-A', admissionDate: '2022-09-12', guardianName: 'Mr. Kayode Balogun', guardianPhone: '+234 805 741 2202', address: '18 Bode Thomas Street, Surulere, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0144', fullName: 'Zainab Bello', email: 'zainab.bello@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2010-02-11', classKey: 'SSS 2', armKey: 'SSS 2-A', admissionDate: '2022-09-12', guardianName: 'Alhaji Musa Bello', guardianPhone: '+234 807 741 2203', address: '9 Opebi Road, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0145', fullName: 'Emeka Eze', email: 'emeka.eze@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2009-06-27', classKey: 'SSS 2', armKey: 'SSS 2-A', admissionDate: '2022-09-14', guardianName: 'Mrs. Ifeoma Eze', guardianPhone: '+234 809 741 2204', address: '77 Isaac John Street, GRA, Ikeja, Lagos', transport: 'none' },
    { studentId: 'CRV-2026-0146', fullName: 'Oluwadamilola Ajayi', email: 'damilola.ajayi@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2010-01-24', classKey: 'SSS 2', armKey: 'SSS 2-A', admissionDate: '2022-09-12', guardianName: 'Mr. Segun Ajayi', guardianPhone: '+234 802 612 3105', address: '14 Toyin Street, Ikeja, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0147', fullName: 'Uchechukwu Okafor', email: 'uche.okafor@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2009-09-30', classKey: 'SSS 2', armKey: 'SSS 2-B', admissionDate: '2022-09-12', guardianName: 'Mr. Daniel Okafor', guardianPhone: '+234 803 555 0121', address: '6 Joel Ogunnaike Street, GRA, Ikeja', transport: 'none' },
    { studentId: 'CRV-2026-0148', fullName: 'Aishat Suleiman', email: 'aishat.suleiman@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2010-04-12', classKey: 'SSS 2', armKey: 'SSS 2-B', admissionDate: '2022-09-15', guardianName: 'Mrs. Maryam Suleiman', guardianPhone: '+234 806 612 3107', address: '29 Awolowo Way, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0149', fullName: 'David Okonkwo', email: 'david.okonkwo@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2009-12-08', classKey: 'SSS 2', armKey: 'SSS 2-B', admissionDate: '2022-09-12', guardianName: 'Dr. Peter Okonkwo', guardianPhone: '+234 803 612 3108', address: '81 Adeniyi Jones Avenue, Ikeja, Lagos', transport: 'one_way', status: 'transferred' },

    // SSS 1 (7 students: 4 A, 3 B)
    { studentId: 'CRV-2026-0188', fullName: 'Blessing Udoh', email: 'blessing.udoh@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2010-09-05', classKey: 'SSS 1', armKey: 'SSS 1-A', admissionDate: '2023-09-11', guardianName: 'Mr. Effiong Udoh', guardianPhone: '+234 802 741 3310', address: '301 Herbert Macaulay Way, Yaba, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0189', fullName: 'Sadiq Abdullahi', email: 'sadiq.abdullahi@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2010-07-19', classKey: 'SSS 1', armKey: 'SSS 1-A', admissionDate: '2023-09-11', guardianName: 'Alhaji Garba Abdullahi', guardianPhone: '+234 805 741 3311', address: '22 Mobolaji Bank Anthony Way, Ikeja', transport: 'two_way' },
    { studentId: 'CRV-2026-0190', fullName: 'Kemi Adeyinka', email: 'kemi.adeyinka@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2011-01-14', classKey: 'SSS 1', armKey: 'SSS 1-A', admissionDate: '2023-09-11', guardianName: 'Mrs. Yewande Adeyinka', guardianPhone: '+234 807 741 3312', address: '11 Ogudu Road, Ojota, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0191', fullName: 'Nonso Agu', email: 'nonso.agu@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2010-10-28', classKey: 'SSS 1', armKey: 'SSS 1-A', admissionDate: '2023-09-11', guardianName: 'Mr. Chidi Agu', guardianPhone: '+234 809 741 3313', address: '4 Gbagada Expressway, Lagos', transport: 'none' },
    { studentId: 'CRV-2026-0192', fullName: 'Halima Lawal', email: 'halima.lawal@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2011-03-09', classKey: 'SSS 1', armKey: 'SSS 1-B', admissionDate: '2023-09-13', guardianName: 'Mr. Idris Lawal', guardianPhone: '+234 803 741 3314', address: '56 Oba Akran Avenue, Ikeja, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0193', fullName: 'Femi Ogunbiyi', email: 'femi.ogunbiyi@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2010-05-22', classKey: 'SSS 1', armKey: 'SSS 1-B', admissionDate: '2023-09-11', guardianName: 'Mrs. Joke Ogunbiyi', guardianPhone: '+234 812 741 3315', address: '19 Shomolu Street, Anthony Village', transport: 'none' },
    { studentId: 'CRV-2026-0194', fullName: 'Nneka Emenike', email: 'nneka.emenike@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2010-12-01', classKey: 'SSS 1', armKey: 'SSS 1-B', admissionDate: '2023-09-11', guardianName: 'Mrs. Ada Emenike', guardianPhone: '+234 813 741 3316', address: '37 Ogunlana Drive, Surulere, Lagos', transport: 'two_way' },

    // SSS 3 (7 students: 4 A, 2 B, 1 graduated)
    { studentId: 'CRV-2026-0101', fullName: 'Olamide Adesanya', email: 'olamide.adesanya@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2008-06-15', classKey: 'SSS 3', armKey: 'SSS 3-A', admissionDate: '2021-09-13', guardianName: 'Mr. Babatunde Adesanya', guardianPhone: '+234 803 801 1101', address: '5 Olowu Street, Ikeja, Lagos', transport: 'none' },
    { studentId: 'CRV-2026-0102', fullName: 'Chisom Nnamdi', email: 'chisom.nnamdi@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2008-11-21', classKey: 'SSS 3', armKey: 'SSS 3-A', admissionDate: '2021-09-13', guardianName: 'Mrs. Ngozi Nnamdi', guardianPhone: '+234 806 801 1102', address: '68 Admiralty Way, Lekki Phase 1', transport: 'two_way' },
    { studentId: 'CRV-2026-0103', fullName: 'Yusuf Garba', email: 'yusuf.garba@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2008-04-03', classKey: 'SSS 3', armKey: 'SSS 3-A', admissionDate: '2021-09-13', guardianName: 'Alhaji Musa Bello', guardianPhone: '+234 807 741 2203', address: '9 Opebi Road, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0104', fullName: 'Damilare Coker', email: 'damilare.coker@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2009-01-19', classKey: 'SSS 3', armKey: 'SSS 3-A', admissionDate: '2021-09-15', guardianName: 'Mrs. Folake Coker', guardianPhone: '+234 805 801 1104', address: '12 Maryland Crescent, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0105', fullName: 'Grace Essien', email: 'grace.essien@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2008-09-10', classKey: 'SSS 3', armKey: 'SSS 3-B', admissionDate: '2021-09-13', guardianName: 'Mr. Bassey Essien', guardianPhone: '+234 809 801 1105', address: '44 Joel Ogunnaike, GRA, Ikeja', transport: 'one_way' },
    { studentId: 'CRV-2026-0106', fullName: 'Victor Igwe', email: 'victor.igwe@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2008-07-28', classKey: 'SSS 3', armKey: 'SSS 3-B', admissionDate: '2021-09-13', guardianName: 'Mrs. Rose Igwe', guardianPhone: '+234 802 801 1106', address: '101 Ikorodu Road, Palmgrove, Lagos', transport: 'none' },
    { studentId: 'CRV-2025-0098', fullName: 'Bolanle Falade', email: 'bolanle.falade@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2007-10-12', classKey: 'SSS 3', armKey: 'SSS 3-A', admissionDate: '2020-09-14', guardianName: 'Mr. Wale Falade', guardianPhone: '+234 810 801 1107', address: '21 Magodo Phase 2, Lagos', transport: 'none', status: 'graduated' },

    // JSS 2 (7 students: 4 A, 3 B)
    { studentId: 'CRV-2026-0210', fullName: 'Ibrahim Danjuma', email: 'ibrahim.danjuma@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2012-03-17', classKey: 'JSS 2', armKey: 'JSS 2-A', admissionDate: '2025-09-08', guardianName: 'Mrs. Aisha Danjuma', guardianPhone: '+234 810 741 4405', address: '15 Kudirat Abiola Way, Oregun, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0215', fullName: 'Chinedu Nwosu', email: 'chinedu.nwosu@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2012-05-14', classKey: 'JSS 2', armKey: 'JSS 2-A', admissionDate: '2025-09-08', guardianName: 'Mrs. Ngozi Nwosu', guardianPhone: '+234 803 741 2201', address: '42 Allen Avenue, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0216', fullName: 'Toluwani Balogun', email: 'toluwani.balogun@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2012-08-29', classKey: 'JSS 2', armKey: 'JSS 2-A', admissionDate: '2025-09-08', guardianName: 'Mr. Kayode Balogun', guardianPhone: '+234 805 741 2202', address: '18 Bode Thomas Street, Surulere, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0217', fullName: 'Kamsi Ojo', email: 'kamsi.ojo@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2012-01-06', classKey: 'JSS 2', armKey: 'JSS 2-A', admissionDate: '2025-09-08', guardianName: 'Mrs. Bola Ojo', guardianPhone: '+234 803 912 4408', address: '8 Alausa Secretariat Road, Ikeja', transport: 'none' },
    { studentId: 'CRV-2026-0218', fullName: 'Zara Abdulkadir', email: 'zara.abdulkadir@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2012-10-11', classKey: 'JSS 2', armKey: 'JSS 2-B', admissionDate: '2025-09-10', guardianName: 'Mr. Kabir Abdulkadir', guardianPhone: '+234 806 912 4409', address: '33 Omole Estate Phase 1, Ikeja', transport: 'two_way' },
    { studentId: 'CRV-2026-0219', fullName: 'Samuel Oladipo', email: 'samuel.oladipo@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2012-06-04', classKey: 'JSS 2', armKey: 'JSS 2-B', admissionDate: '2025-09-08', guardianName: 'Mrs. Funke Oladipo', guardianPhone: '+234 807 912 4410', address: '60 Ogba Road, Agege, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0220', fullName: 'Miracle Etim', email: 'miracle.etim@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2012-12-18', classKey: 'JSS 2', armKey: 'JSS 2-B', admissionDate: '2025-09-08', guardianName: 'Mr. Udofia Etim', guardianPhone: '+234 809 912 4411', address: '17 Eric Moore Road, Surulere, Lagos', transport: 'none' },

    // JSS 1 (7 students: 4 A, 3 B)
    { studentId: 'CRV-2026-0301', fullName: 'Adaeze Eze', email: 'adaeze.eze@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2013-07-12', classKey: 'JSS 1', armKey: 'JSS 1-A', admissionDate: '2026-09-07', guardianName: 'Mrs. Ifeoma Eze', guardianPhone: '+234 809 741 2204', address: '77 Isaac John Street, GRA, Ikeja, Lagos', transport: 'none' },
    { studentId: 'CRV-2026-0302', fullName: 'Mustapha Danjuma', email: 'mustapha.danjuma@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2013-09-23', classKey: 'JSS 1', armKey: 'JSS 1-A', admissionDate: '2026-09-07', guardianName: 'Mrs. Aisha Danjuma', guardianPhone: '+234 810 741 4405', address: '15 Kudirat Abiola Way, Oregun, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0303', fullName: 'Temiloluwa Adebisi', email: 'temi.adebisi@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2013-11-30', classKey: 'JSS 1', armKey: 'JSS 1-A', admissionDate: '2026-09-07', guardianName: 'Mr. Bayo Adebisi', guardianPhone: '+234 803 310 5503', address: '26 Allen Avenue, Ikeja, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0304', fullName: 'Joshua Olatunji', email: 'joshua.olatunji@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2013-04-16', classKey: 'JSS 1', armKey: 'JSS 1-A', admissionDate: '2026-09-07', guardianName: 'Mrs. Grace Olatunji', guardianPhone: '+234 805 310 5504', address: '48 Opebi Link Road, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0305', fullName: 'Chidinma Obi', email: 'chidinma.obi@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2013-02-27', classKey: 'JSS 1', armKey: 'JSS 1-B', admissionDate: '2026-09-09', guardianName: 'Dr. Emeka Obi', guardianPhone: '+234 806 310 5505', address: '71 Awolowo Way, Ikeja, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0306', fullName: 'Daniel Nwafor', email: 'daniel.nwafor@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2013-08-08', classKey: 'JSS 1', armKey: 'JSS 1-B', admissionDate: '2026-09-07', guardianName: 'Mrs. Nkechi Nwafor', guardianPhone: '+234 812 310 5506', address: '39 Ladoke Akintola, GRA, Ikeja', transport: 'none' },
    { studentId: 'CRV-2026-0307', fullName: 'Rukayat Mohammed', email: 'rukayat.mohammed@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2013-05-19', classKey: 'JSS 1', armKey: 'JSS 1-B', admissionDate: '2026-09-07', guardianName: 'Alhaji Sani Mohammed', guardianPhone: '+234 814 310 5507', address: '12 Agidingbi Road, Ikeja, Lagos', transport: 'two_way', status: 'withdrawn' },

    // JSS 3 (6 students: 3 A, 3 B)
    { studentId: 'CRV-2026-0260', fullName: 'Tobias Udoh', email: 'tobias.udoh@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2011-04-08', classKey: 'JSS 3', armKey: 'JSS 3-A', admissionDate: '2024-09-09', guardianName: 'Mr. Effiong Udoh', guardianPhone: '+234 802 741 3310', address: '301 Herbert Macaulay Way, Yaba, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0261', fullName: 'Precious Okolie', email: 'precious.okolie@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2011-08-14', classKey: 'JSS 3', armKey: 'JSS 3-A', admissionDate: '2024-09-09', guardianName: 'Mrs. Joy Okolie', guardianPhone: '+234 803 420 6602', address: '92 Toyin Street, Ikeja, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0262', fullName: 'Abdulrahman Sani', email: 'abdulrahman.sani@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2011-02-22', classKey: 'JSS 3', armKey: 'JSS 3-A', admissionDate: '2024-09-09', guardianName: 'Alhaji Umar Sani', guardianPhone: '+234 805 420 6603', address: '20 Ogba-Ijaiye Road, Lagos', transport: 'none' },
    { studentId: 'CRV-2026-0263', fullName: 'Eniola Ogunlana', email: 'eniola.ogunlana@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2011-11-05', classKey: 'JSS 3', armKey: 'JSS 3-B', admissionDate: '2024-09-11', guardianName: 'Mr. Wale Ogunlana', guardianPhone: '+234 807 420 6604', address: '54 Gbagada Phase 2, Lagos', transport: 'two_way' },
    { studentId: 'CRV-2026-0264', fullName: 'Kelvin Obaseki', email: 'kelvin.obaseki@student.crestview.sch.ng', gender: 'Male', dateOfBirth: '2011-06-30', classKey: 'JSS 3', armKey: 'JSS 3-B', admissionDate: '2024-09-09', guardianName: 'Mrs. Osas Obaseki', guardianPhone: '+234 809 420 6605', address: '16 Akowonjo Road, Egbeda, Lagos', transport: 'one_way' },
    { studentId: 'CRV-2026-0265', fullName: 'Sophia Chukwu', email: 'sophia.chukwu@student.crestview.sch.ng', gender: 'Female', dateOfBirth: '2011-09-17', classKey: 'JSS 3', armKey: 'JSS 3-B', admissionDate: '2024-09-09', guardianName: 'Mr. Ikechukwu Chukwu', guardianPhone: '+234 813 420 6606', address: '31 Ajao Estate, Airport Road, Lagos', transport: 'none' },
  ];

  const students = [];
  const studentByCode = {};
  for (const sd of studentDefs) {
    const names = deriveStudentNames({ fullName: sd.fullName });
    const age = computeAgeFromDob(sd.dateOfBirth);
    const sUser = await getOrCreateUser({
      email: sd.email,
      fullName: sd.fullName,
      role: 'student',
      isDemo: true,
    });
    let sDoc = await Student.findOne({ studentId: sd.studentId }).lean();
    if (!sDoc) {
      sDoc = await Student.create({
        userId: sUser._id,
        studentId: sd.studentId,
        firstName: names.firstName,
        lastName: names.lastName,
        fullName: sd.fullName,
        email: sd.email,
        gender: sd.gender,
        dateOfBirth: sd.dateOfBirth,
        age,
        classId: classes[sd.classKey]._id,
        armId: arms[sd.armKey]._id,
        sessionId: currentSession._id,
        currentTermId: currentTerm._id,
        transportationOption: sd.transport || 'none',
        admissionDate: sd.admissionDate,
        address: sd.address,
        guardianName: sd.guardianName,
        guardianPhone: sd.guardianPhone,
        status: sd.status || 'active',
        isDemo: true,
      });
    } else {
      // Backfill new schema fields if missing on an older local DB
      const patch = {};
      if (!sDoc.firstName) patch.firstName = names.firstName;
      if (!sDoc.lastName) patch.lastName = names.lastName;
      if (sDoc.age == null) patch.age = age;
      if (!sDoc.transportationOption && sd.transport) patch.transportationOption = sd.transport;
      if (Object.keys(patch).length > 0) {
        sDoc = await Student.findByIdAndUpdate(sDoc._id, { $set: patch }, { new: true }).lean();
      }
    }

    const existingEnroll = await Enrollment.findOne({
      studentId: sDoc._id,
      classId: classes[sd.classKey]._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
    }).lean();
    if (!existingEnroll) {
      await Enrollment.create({
        studentId: sDoc._id,
        classId: classes[sd.classKey]._id,
        armId: arms[sd.armKey]._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        status: sd.status === 'graduated' ? 'completed' : sd.status === 'transferred' ? 'transferred' : 'enrolled',
      });
    }

    // Historical enrollment for returning SSS 2 & JSS 2 students
    if (['SSS 2', 'JSS 2'].includes(sd.classKey)) {
      const histEnroll = await Enrollment.findOne({
        studentId: sDoc._id,
        sessionId: prevSession._id,
        termId: prevTerm._id,
      }).lean();
      if (!histEnroll) {
        await Enrollment.create({
          studentId: sDoc._id,
          classId: classes[sd.classKey]._id,
          armId: arms[sd.armKey]._id,
          sessionId: prevSession._id,
          termId: prevTerm._id,
          status: 'promoted',
        });
      }
    }

    const entry = { user: sUser, profile: sDoc, def: sd };
    students.push(entry);
    studentByCode[sd.studentId] = entry;
  }

  // 10 Parents / Guardians (Mrs. Ngozi Nwosu kept exact as PAR-2026-001)
  const parentDefs = [
    {
      parentId: 'PAR-2026-001',
      email: 'ngozi.nwosu@parent.crestview.sch.ng',
      fullName: 'Mrs. Ngozi Nwosu',
      phone: '+234 803 741 2201',
      address: '42 Allen Avenue, Ikeja, Lagos',
      relationship: 'Mother',
      occupation: 'Architect',
      wardCodes: ['CRV-2026-0142', 'CRV-2026-0215'],
    },
    {
      parentId: 'PAR-2026-002',
      email: 'kayode.balogun@parent.crestview.sch.ng',
      fullName: 'Mr. Kayode Balogun',
      phone: '+234 805 741 2202',
      address: '18 Bode Thomas Street, Surulere, Lagos',
      relationship: 'Father',
      occupation: 'Civil Engineer',
      wardCodes: ['CRV-2026-0143', 'CRV-2026-0216'],
    },
    {
      parentId: 'PAR-2026-003',
      email: 'musa.bello@parent.crestview.sch.ng',
      fullName: 'Alhaji Musa Bello',
      phone: '+234 807 741 2203',
      address: '9 Opebi Road, Ikeja, Lagos',
      relationship: 'Father',
      occupation: 'Business Executive',
      wardCodes: ['CRV-2026-0144', 'CRV-2026-0103'],
    },
    {
      parentId: 'PAR-2026-004',
      email: 'ifeoma.eze@parent.crestview.sch.ng',
      fullName: 'Mrs. Ifeoma Eze',
      phone: '+234 809 741 2204',
      address: '77 Isaac John Street, GRA, Ikeja, Lagos',
      relationship: 'Mother',
      occupation: 'Pharmacist',
      wardCodes: ['CRV-2026-0145', 'CRV-2026-0301'],
    },
    {
      parentId: 'PAR-2026-005',
      email: 'effiong.udoh@parent.crestview.sch.ng',
      fullName: 'Mr. Effiong Udoh',
      phone: '+234 802 741 3310',
      address: '301 Herbert Macaulay Way, Yaba, Lagos',
      relationship: 'Father',
      occupation: 'Chartered Accountant',
      wardCodes: ['CRV-2026-0188', 'CRV-2026-0260'],
    },
    {
      parentId: 'PAR-2026-006',
      email: 'aisha.danjuma@parent.crestview.sch.ng',
      fullName: 'Mrs. Aisha Danjuma',
      phone: '+234 810 741 4405',
      address: '15 Kudirat Abiola Way, Oregun, Ikeja, Lagos',
      relationship: 'Mother',
      occupation: 'Medical Doctor',
      wardCodes: ['CRV-2026-0210', 'CRV-2026-0302'],
    },
    {
      parentId: 'PAR-2026-007',
      email: 'segun.ajayi@parent.crestview.sch.ng',
      fullName: 'Mr. Segun Ajayi',
      phone: '+234 802 612 3105',
      address: '14 Toyin Street, Ikeja, Lagos',
      relationship: 'Father',
      occupation: 'Software Architect',
      wardCodes: ['CRV-2026-0146'],
    },
    {
      parentId: 'PAR-2026-008',
      email: 'maryam.suleiman@parent.crestview.sch.ng',
      fullName: 'Mrs. Maryam Suleiman',
      phone: '+234 806 612 3107',
      address: '29 Awolowo Way, Ikeja, Lagos',
      relationship: 'Mother',
      occupation: 'Legal Practitioner',
      wardCodes: ['CRV-2026-0148'],
    },
    {
      parentId: 'PAR-2026-009',
      email: 'emeka.obi@parent.crestview.sch.ng',
      fullName: 'Dr. Emeka Obi',
      phone: '+234 806 310 5505',
      address: '71 Awolowo Way, Ikeja, Lagos',
      relationship: 'Father',
      occupation: 'University Lecturer',
      wardCodes: ['CRV-2026-0305'],
    },
    {
      parentId: 'PAR-2026-010',
      email: 'ngozi.nnamdi@parent.crestview.sch.ng',
      fullName: 'Mrs. Ngozi Nnamdi',
      phone: '+234 806 801 1102',
      address: '68 Admiralty Way, Lekki Phase 1, Lagos',
      relationship: 'Mother',
      occupation: 'Bank Manager',
      wardCodes: ['CRV-2026-0102'],
    },
  ];

  const parents = [];
  for (const pd of parentDefs) {
    const pUser = await getOrCreateUser({
      email: pd.email,
      fullName: pd.fullName,
      role: 'parent',
      phone: pd.phone,
      isDemo: true,
    });
    const wardIds = pd.wardCodes.map((c) => studentByCode[c]?.profile?._id).filter(Boolean);
    let pDoc = await Parent.findOne({ parentId: pd.parentId }).lean();
    if (!pDoc) {
      pDoc = await Parent.create({
        userId: pUser._id,
        parentId: pd.parentId,
        fullName: pd.fullName,
        email: pd.email,
        phone: pd.phone,
        address: pd.address,
        relationship: pd.relationship,
        occupation: pd.occupation,
        children: wardIds,
        isActive: true,
        isDemo: true,
      });
    } else if (wardIds.length > (pDoc.children?.length || 0)) {
      const merged = [...new Set([...(pDoc.children || []).map(String), ...wardIds.map(String)])];
      pDoc = await Parent.findByIdAndUpdate(pDoc._id, { $set: { children: merged } }, { new: true }).lean();
    }
    parents.push({ user: pUser, profile: pDoc });
  }

  return { adminUser, teachers, teacherByStaffId, students, studentByCode, parents };
}

async function ensureDemoAcademics(ctx, people) {
  const { prevSession, currentSession, prevTerm, currentTerm, classes, arms, subjects } = ctx;
  const { adminUser, teachers, teacherByStaffId, students, studentByCode } = people;

  const juniorSubjectCodes = ['MTH', 'ENG', 'BSC', 'BST', 'SOS', 'BUS', 'CSC', 'CIV'];
  const seniorSubjectCodes = ['MTH', 'ENG', 'PHY', 'CHM', 'BIO', 'CSC', 'ECN', 'CIV'];

  const activeStudents = students.filter((s) => s.profile.status === 'active');

  // 1. Attendance across all 6 classes for active students (15 school days in Nov 2026)
  const existingAttDocs = await Attendance.find({ sessionId: currentSession._id, termId: currentTerm._id })
    .select('studentId date')
    .lean();
  const attKeys = new Set(existingAttDocs.map((a) => `${String(a.studentId)}|${a.date}`));
  const newAttendance = [];

  for (let sIdx = 0; sIdx < activeStudents.length; sIdx++) {
    const stu = activeStudents[sIdx].profile;
    const isAmara = stu.studentId === 'CRV-2026-0142';
    const isTunde = stu.studentId === 'CRV-2026-0143';
    const isZainab = stu.studentId === 'CRV-2026-0144';
    const isEmeka = stu.studentId === 'CRV-2026-0145';
    const recordedBy = teachers[0]?.user?._id || adminUser._id;

    for (let dIdx = 0; dIdx < SCHOOL_DATES_NOV_2026.length; dIdx++) {
      const date = SCHOOL_DATES_NOV_2026[dIdx];
      const key = `${String(stu._id)}|${date}`;
      if (attKeys.has(key)) continue;

      let status = 'present';
      let remark = '';
      if (isAmara) {
        if (dIdx === 6) status = 'late';
        if (dIdx === 11) {
          status = 'excused';
          remark = 'Represented the school at an inter-school quiz competition';
        }
      } else if (isTunde) {
        if (dIdx === 3 || dIdx === 9) status = 'absent';
      } else if (isZainab) {
        if (dIdx === 4) status = 'late';
      } else if (isEmeka) {
        if (dIdx === 1 || dIdx === 7 || dIdx === 13) status = 'absent';
      } else {
        const seedVal = deterministicOffset(`${stu.studentId}-${date}`, 23);
        if (seedVal === 0) {
          status = 'absent';
          remark = 'Parent called in — unwell';
        } else if (seedVal === 1 || seedVal === 2) {
          status = 'late';
          remark = 'Arrived after morning assembly due to traffic';
        } else if (seedVal === 3) {
          status = 'excused';
          remark = 'Approved sports / club representation';
        }
      }

      newAttendance.push({
        studentId: stu._id,
        classId: stu.classId,
        armId: stu.armId,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        date,
        status,
        remark,
        recordedBy,
      });
    }
  }
  if (newAttendance.length > 0) {
    await Attendance.create(newAttendance);
  }

  // Historical attendance for SSS 2 & JSS 2 (2025/2026 Third Term)
  const histAttDocs = await Attendance.find({ sessionId: prevSession._id, termId: prevTerm._id })
    .select('studentId date')
    .lean();
  const histAttKeys = new Set(histAttDocs.map((a) => `${String(a.studentId)}|${a.date}`));
  const newHistAtt = [];
  for (const s of activeStudents) {
    const clsName = s.def.classKey;
    if (!['SSS 2', 'JSS 2'].includes(clsName)) continue;
    for (const date of HISTORICAL_DATES_JUN_2026) {
      const key = `${String(s.profile._id)}|${date}`;
      if (histAttKeys.has(key)) continue;
      const roll = deterministicOffset(`hist-${s.profile.studentId}-${date}`, 20);
      newHistAtt.push({
        studentId: s.profile._id,
        classId: s.profile.classId,
        armId: s.profile.armId,
        sessionId: prevSession._id,
        termId: prevTerm._id,
        date,
        status: roll === 0 ? 'absent' : roll === 1 ? 'late' : 'present',
        remark: '',
        recordedBy: teachers[0]?.user?._id || adminUser._id,
      });
    }
  }
  if (newHistAtt.length > 0) {
    await Attendance.create(newHistAtt);
  }

  // 2. Results for ALL active students in current term
  // - JSS 1, JSS 2, SSS 1, SSS 2: published & locked + published report cards
  // - JSS 3: unpublished (draft) results & draft report cards (for testing publish workflow!)
  // - SSS 3: partial unpublished results (first 5 subjects) so score-entry workflow is testable
  const existingResults = await Result.find().select('studentId subjectId sessionId termId').lean();
  const resultKeys = new Set(
    existingResults.map((r) => `${String(r.studentId)}|${String(r.subjectId)}|${String(r.sessionId)}|${String(r.termId)}`)
  );

  const publishClasses = new Set(['JSS 1', 'JSS 2', 'SSS 1', 'SSS 2']);
  const newResults = [];

  for (const s of activeStudents) {
    const stu = s.profile;
    const isSenior = ['SSS 1', 'SSS 2', 'SSS 3'].includes(s.def.classKey);
    let subjectCodes = isSenior ? seniorSubjectCodes : juniorSubjectCodes;
    if (s.def.classKey === 'SSS 3') {
      subjectCodes = seniorSubjectCodes.slice(0, 5); // leave 3 subjects open for score entry testing
    }
    const isPublished = publishClasses.has(s.def.classKey);
    const abilityBase = 11 + deterministicOffset(stu.studentId, 7); // 11..17 base

    for (let i = 0; i < subjectCodes.length; i++) {
      const subj = subjects[subjectCodes[i]];
      if (!subj) continue;
      const curKey = `${String(stu._id)}|${String(subj._id)}|${String(currentSession._id)}|${String(currentTerm._id)}`;
      if (!resultKeys.has(curKey)) {
        const variance = ((i + deterministicOffset(stu.studentId, 5)) % 5) - 2;
        const ca = Math.min(20, Math.max(7, abilityBase + variance));
        const test = Math.min(20, Math.max(7, abilityBase - 1 + ((i * 2) % 4)));
        const exam = Math.min(60, Math.max(20, abilityBase * 2.8 + ((i * 3) % 11) - 4));
        const caR = Math.round(ca);
        const testR = Math.round(test);
        const examR = Math.round(exam);
        const total = Math.min(100, caR + testR + examR);
        const { grade, remark } = computeGrade(total, DEFAULT_GRADING_SCALE);

        newResults.push({
          studentId: stu._id,
          subjectId: subj._id,
          classId: stu.classId,
          armId: stu.armId,
          sessionId: currentSession._id,
          termId: currentTerm._id,
          caScore: caR,
          testScore: testR,
          examScore: examR,
          totalScore: total,
          grade,
          remark,
          isPublished,
          locked: isPublished,
          updatedBy: teachers[0]?.user?._id || adminUser._id,
        });
      }

      // Historical results (2025/2026 Third Term) for SSS 2 & JSS 2
      if (['SSS 2', 'JSS 2'].includes(s.def.classKey)) {
        const prevKey = `${String(stu._id)}|${String(subj._id)}|${String(prevSession._id)}|${String(prevTerm._id)}`;
        if (!resultKeys.has(prevKey)) {
          const pCa = Math.min(20, Math.max(7, abilityBase - 1 + (i % 3)));
          const pTest = Math.min(20, Math.max(7, abilityBase - 1 + ((i + 1) % 3)));
          const pExam = Math.min(60, Math.max(20, Math.round(abilityBase * 2.6) + ((i * 2) % 9) - 3));
          const pTotal = Math.min(100, pCa + pTest + pExam);
          const pGrade = computeGrade(pTotal, DEFAULT_GRADING_SCALE);

          newResults.push({
            studentId: stu._id,
            subjectId: subj._id,
            classId: stu.classId,
            armId: stu.armId,
            sessionId: prevSession._id,
            termId: prevTerm._id,
            caScore: pCa,
            testScore: pTest,
            examScore: pExam,
            totalScore: pTotal,
            grade: pGrade.grade,
            remark: pGrade.remark,
            isPublished: true,
            locked: true,
            updatedBy: adminUser._id,
          });
        }
      }
    }
  }
  if (newResults.length > 0) {
    await Result.create(newResults);
  }

  // Generate/refresh report cards
  for (const className of ['JSS 1', 'JSS 2', 'SSS 1', 'SSS 2']) {
    await generateClassReportCards({
      classId: classes[className]._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      approvedBy: adminUser._id,
      publish: true,
    });
  }
  // Draft report cards for JSS 3 so admin can test reviewing & publishing
  await generateClassReportCards({
    classId: classes['JSS 3']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    approvedBy: null,
    publish: false,
  });
  // Historical published report cards for SSS 2 & JSS 2
  for (const className of ['SSS 2', 'JSS 2']) {
    await generateClassReportCards({
      classId: classes[className]._id,
      sessionId: prevSession._id,
      termId: prevTerm._id,
      approvedBy: adminUser._id,
      publish: true,
    });
  }

  // 3. Timetables across all 6 classes (A arms)
  const existingTT = await Timetable.find({ sessionId: currentSession._id, termId: currentTerm._id })
    .select('classId armId dayOfWeek startTime')
    .lean();
  const ttKeys = new Set(existingTT.map((t) => `${String(t.classId)}|${String(t.armId || '')}|${t.dayOfWeek}|${t.startTime}`));

  const ttPlans = {
    'JSS 1': [
      ['Monday', '08:00', '09:00', 'MTH', 'STF-2019-002', 'JSS Block · 101'],
      ['Monday', '09:15', '10:15', 'ENG', 'STF-2023-022', 'JSS Block · 101'],
      ['Tuesday', '08:00', '09:00', 'BSC', 'STF-2024-028', 'Junior Science Lab'],
      ['Wednesday', '09:15', '10:15', 'SOS', 'STF-2022-019', 'JSS Block · 101'],
      ['Thursday', '10:45', '11:45', 'CCA', 'STF-2023-025', 'Art Studio'],
      ['Friday', '08:00', '09:00', 'FRN', 'STF-2023-022', 'JSS Block · 101'],
    ],
    'JSS 2': [
      ['Monday', '08:00', '09:00', 'ENG', 'STF-2022-014', 'JSS Block · 102'],
      ['Tuesday', '09:15', '10:15', 'MTH', 'STF-2022-014', 'JSS Block · 102'],
      ['Wednesday', '10:45', '11:45', 'BSC', 'STF-2020-003', 'Junior Science Lab'],
      ['Thursday', '08:00', '09:00', 'CSC', 'STF-2020-003', 'ICT Laboratory'],
      ['Friday', '09:15', '10:15', 'CIV', 'STF-2022-014', 'JSS Block · 102'],
      ['Friday', '10:45', '11:45', 'PHE', 'STF-2023-025', 'Sports Complex'],
    ],
    'JSS 3': [
      ['Monday', '09:15', '10:15', 'MTH', 'STF-2019-002', 'JSS Block · 103'],
      ['Tuesday', '08:00', '09:00', 'ENG', 'STF-2023-022', 'JSS Block · 103'],
      ['Wednesday', '08:00', '09:00', 'BUS', 'STF-2020-007', 'JSS Block · 103'],
      ['Thursday', '09:15', '10:15', 'BSC', 'STF-2024-028', 'Junior Science Lab'],
      ['Friday', '08:00', '09:00', 'BST', 'STF-2023-025', 'Technical Workshop'],
    ],
    'SSS 1': [
      ['Monday', '08:00', '09:00', 'MTH', 'STF-2021-008', 'Block A · 105'],
      ['Tuesday', '09:15', '10:15', 'CHM', 'STF-2021-011', 'Chemistry Lab'],
      ['Wednesday', '08:00', '09:00', 'ENG', 'STF-2022-014', 'Block B · 105'],
      ['Thursday', '08:00', '09:00', 'BIO', 'STF-2024-028', 'Biology Lab'],
      ['Friday', '10:45', '11:45', 'ACC', 'STF-2020-007', 'Block A · 105'],
    ],
    'SSS 2': [
      ['Monday', '08:00', '09:00', 'MTH', 'STF-2021-008', 'Block A · 201'],
      ['Monday', '09:15', '10:15', 'ENG', 'STF-2022-014', 'Block B · 104'],
      ['Monday', '10:45', '11:45', 'PHY', 'STF-2021-008', 'Science Lab 1'],
      ['Tuesday', '08:00', '09:00', 'CSC', 'STF-2020-003', 'ICT Laboratory'],
      ['Tuesday', '09:15', '10:15', 'CHM', 'STF-2021-008', 'Chemistry Lab'],
      ['Tuesday', '11:00', '12:00', 'ECN', 'STF-2020-003', 'Block A · 204'],
      ['Wednesday', '08:00', '09:00', 'BIO', 'STF-2020-003', 'Biology Lab'],
      ['Wednesday', '09:15', '10:15', 'MTH', 'STF-2021-008', 'Block A · 201'],
      ['Wednesday', '10:45', '11:45', 'LIT', 'STF-2022-014', 'School Library'],
      ['Thursday', '08:00', '09:00', 'PHY', 'STF-2021-008', 'Science Lab 1'],
      ['Thursday', '09:15', '10:15', 'CIV', 'STF-2022-014', 'Block B · 108'],
      ['Thursday', '11:00', '12:00', 'CSC', 'STF-2020-003', 'ICT Laboratory'],
      ['Friday', '08:00', '09:00', 'ENG', 'STF-2022-014', 'Block B · 104'],
      ['Friday', '09:15', '10:15', 'MTH', 'STF-2021-008', 'Block A · 201'],
      ['Friday', '10:45', '11:45', 'ECN', 'STF-2020-003', 'Block A · 204'],
    ],
    'SSS 3': [
      ['Monday', '08:00', '09:00', 'CHM', 'STF-2021-011', 'Chemistry Lab'],
      ['Tuesday', '08:00', '09:00', 'PHY', 'STF-2021-008', 'Science Lab 1'],
      ['Wednesday', '09:15', '10:15', 'GOV', 'STF-2022-019', 'Block A · 301'],
      ['Thursday', '08:00', '09:00', 'ACC', 'STF-2020-007', 'Block A · 301'],
      ['Friday', '09:15', '10:15', 'ECN', 'STF-2022-019', 'Block A · 301'],
    ],
  };

  const newTT = [];
  for (const [clsName, entries] of Object.entries(ttPlans)) {
    const cls = classes[clsName];
    const arm = arms[`${clsName}-A`];
    for (const [dayOfWeek, startTime, endTime, code, staffId, room] of entries) {
      const subj = subjects[code];
      if (!cls || !subj) continue;
      const key = `${String(cls._id)}|${String(arm?._id || '')}|${dayOfWeek}|${startTime}`;
      if (ttKeys.has(key)) continue;
      newTT.push({
        classId: cls._id,
        armId: arm?._id || null,
        subjectId: subj._id,
        teacherId: teacherByStaffId[staffId]?.profile?._id || null,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        dayOfWeek,
        startTime,
        endTime,
        room,
        type: 'lesson',
      });
    }
  }
  if (newTT.length > 0) {
    await Timetable.create(newTT);
  }

  // 4. Online Examinations, Questions & Attempts
  const examDefs = [
    {
      title: 'SSS 2 Mid-Term Physics Assessment',
      type: 'examination',
      className: 'SSS 2',
      subjectCode: 'PHY',
      staffId: 'STF-2021-008',
      instructions: 'Answer all 5 questions within 30 minutes. Objective questions are marked automatically when you submit; the short-answer question will be marked by your Physics teacher.',
      examDate: '2026-12-01',
      startTime: '00:00',
      endTime: '23:59',
      durationMinutes: 30,
      totalMarks: 15,
      status: 'published',
      resultsPublished: false,
      questions: [
        { type: 'mcq', prompt: 'Which SI unit is used to measure electric potential difference between two points in a circuit?', options: ['Ampere (A)', 'Volt (V)', 'Ohm (Ω)', 'Watt (W)'], correctAnswer: 'Volt (V)', marks: 2, order: 1 },
        { type: 'mcq', prompt: 'An object of mass 4 kg accelerates uniformly at 3 m/s². What net force acts on the object?', options: ['7 N', '12 N', '1.33 N', '24 N'], correctAnswer: '12 N', marks: 3, order: 2 },
        { type: 'true_false', prompt: 'Light waves are transverse electromagnetic waves that can propagate through a vacuum.', options: ['True', 'False'], correctAnswer: 'True', marks: 2, order: 3 },
        { type: 'fill_gap', prompt: 'According to Hooke’s Law, extension is directly proportional to the applied force provided the ______ limit is not exceeded.', options: [], correctAnswer: 'elastic', marks: 3, order: 4 },
        { type: 'short_answer', prompt: 'State Newton’s Second Law of Motion and explain one everyday safety application in vehicles.', options: [], correctAnswer: '', marks: 5, order: 5 },
      ],
    },
    {
      title: 'Computer Studies Weekly Test: Hardware & Software',
      type: 'test',
      className: 'SSS 2',
      subjectCode: 'CSC',
      staffId: 'STF-2020-003',
      instructions: 'Answer all 4 questions. Your answers are saved automatically as you move between questions.',
      examDate: '2026-12-01',
      startTime: '00:00',
      endTime: '23:59',
      durationMinutes: 20,
      totalMarks: 10,
      status: 'published',
      resultsPublished: false,
      questions: [
        { type: 'mcq', prompt: 'Which of the following is an output device?', options: ['Keyboard', 'Mouse', 'Monitor', 'Scanner'], correctAnswer: 'Monitor', marks: 2, order: 1 },
        { type: 'mcq', prompt: 'Which part of the computer is often called its "brain" because it carries out instructions?', options: ['Hard disk', 'CPU', 'Power supply', 'Speaker'], correctAnswer: 'CPU', marks: 3, order: 2 },
        { type: 'true_false', prompt: 'RAM is volatile memory: its contents are lost when the computer is switched off.', options: ['True', 'False'], correctAnswer: 'True', marks: 2, order: 3 },
        { type: 'essay', prompt: 'Explain the difference between system software and application software. Give two examples of each.', options: [], correctAnswer: '', marks: 3, order: 4 },
      ],
    },
    {
      title: 'Mathematics Term Diagnostic Test',
      type: 'test',
      className: 'SSS 2',
      subjectCode: 'MTH',
      staffId: 'STF-2021-008',
      instructions: 'Diagnostic evaluation on quadratic equations and coordinate geometry.',
      examDate: '2026-10-22',
      startTime: '09:00',
      endTime: '12:00',
      durationMinutes: 30,
      totalMarks: 10,
      randomizeQuestions: false,
      randomizeOptions: false,
      status: 'closed',
      resultsPublished: true,
      questions: [
        { type: 'mcq', prompt: 'What are the roots of the quadratic equation x² - 5x + 6 = 0?', options: ['x = 2, 3', 'x = -2, -3', 'x = 1, 6', 'x = -1, 6'], correctAnswer: 'x = 2, 3', marks: 5, order: 1 },
        { type: 'mcq', prompt: 'What is the gradient of the line passing through (1, 2) and (4, 11)?', options: ['2', '3', '4', '9'], correctAnswer: '3', marks: 5, order: 2 },
      ],
    },
    {
      title: 'JSS 2 Basic Science Quick Quiz: Energy & Matter',
      type: 'quiz',
      className: 'JSS 2',
      subjectCode: 'BSC',
      staffId: 'STF-2020-003',
      instructions: 'Attempt all 4 objective questions in 15 minutes.',
      examDate: '2026-12-03',
      startTime: '08:00',
      endTime: '20:00',
      durationMinutes: 15,
      totalMarks: 10,
      status: 'published',
      resultsPublished: false,
      questions: [
        { type: 'mcq', prompt: 'Which of these is a renewable source of energy?', options: ['Coal', 'Solar energy', 'Crude oil', 'Natural gas'], correctAnswer: 'Solar energy', marks: 2.5, order: 1 },
        { type: 'true_false', prompt: 'Evaporation changes water from liquid to gas.', options: ['True', 'False'], correctAnswer: 'True', marks: 2.5, order: 2 },
        { type: 'mcq', prompt: 'Which instrument is used to measure temperature?', options: ['Barometer', 'Thermometer', 'Ammeter', 'Ruler'], correctAnswer: 'Thermometer', marks: 2.5, order: 3 },
        { type: 'fill_gap', prompt: 'The basic unit of all living organisms is the ______.', options: [], correctAnswer: 'cell', marks: 2.5, order: 4 },
      ],
    },
    {
      title: 'SSS 1 Algebra & Indices Mid-Term CBT',
      type: 'test',
      className: 'SSS 1',
      subjectCode: 'MTH',
      staffId: 'STF-2021-008',
      instructions: 'Show neat workings on rough paper and select the correct answer.',
      examDate: '2026-11-26',
      startTime: '08:30',
      endTime: '17:00',
      durationMinutes: 25,
      totalMarks: 10,
      status: 'published',
      resultsPublished: true,
      questions: [
        { type: 'mcq', prompt: 'Simplify 2³ × 2²:', options: ['2⁵', '2⁶', '4⁵', '4⁶'], correctAnswer: '2⁵', marks: 3, order: 1 },
        { type: 'mcq', prompt: 'Solve for x: 3x - 7 = 11', options: ['4', '5', '6', '18'], correctAnswer: '6', marks: 4, order: 2 },
        { type: 'true_false', prompt: 'Any non-zero number raised to the power of 0 equals 1.', options: ['True', 'False'], correctAnswer: 'True', marks: 3, order: 3 },
      ],
    },
    {
      title: 'JSS 3 BECE Mock: English Comprehension (Draft)',
      type: 'examination',
      className: 'JSS 3',
      subjectCode: 'ENG',
      staffId: 'STF-2023-022',
      instructions: 'Draft BECE mock examination prepared for administrative review before publishing.',
      examDate: '2026-12-10',
      startTime: '09:00',
      endTime: '11:00',
      durationMinutes: 45,
      totalMarks: 10,
      status: 'draft',
      resultsPublished: false,
      questions: [
        { type: 'mcq', prompt: 'Choose the word nearest in meaning to "diligent":', options: ['Lazy', 'Hardworking', 'Careless', 'Forgetful'], correctAnswer: 'Hardworking', marks: 3, order: 1 },
        { type: 'mcq', prompt: 'Identify the figure of speech: "The wind whispered through the trees."', options: ['Simile', 'Metaphor', 'Personification', 'Hyperbole'], correctAnswer: 'Personification', marks: 3, order: 2 },
        { type: 'short_answer', prompt: 'Write a short formal letter greeting and closing to a school principal.', options: [], correctAnswer: '', marks: 4, order: 3 },
      ],
    },
  ];

  const examDocs = {};
  const questionDocsByExam = {};
  for (const ed of examDefs) {
    let exam = await Examination.findOne({ title: ed.title, classId: classes[ed.className]._id }).lean();
    if (!exam) {
      exam = await Examination.create({
        title: ed.title,
        type: ed.type,
        classId: classes[ed.className]._id,
        subjectId: subjects[ed.subjectCode]._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        teacherId: teacherByStaffId[ed.staffId]?.profile?._id || null,
        instructions: ed.instructions,
        examDate: ed.examDate,
        startTime: ed.startTime,
        endTime: ed.endTime,
        durationMinutes: ed.durationMinutes,
        totalMarks: ed.totalMarks,
        randomizeQuestions: ed.randomizeQuestions ?? true,
        randomizeOptions: ed.randomizeOptions ?? true,
        status: ed.status,
        resultsPublished: ed.resultsPublished,
        isDemo: true,
      });
    }
    examDocs[ed.title] = exam;

    const qList = [];
    for (const q of ed.questions) {
      let qDoc = await Question.findOne({ examinationId: exam._id, order: q.order }).lean();
      if (!qDoc) {
        qDoc = await Question.create({ examinationId: exam._id, ...q });
      }
      qList.push(qDoc);
    }
    questionDocsByExam[ed.title] = qList;
  }

  // Sample graded & awaiting-grading attempts
  const amara = studentByCode['CRV-2026-0142']?.profile;
  const tunde = studentByCode['CRV-2026-0143']?.profile;
  const zainab = studentByCode['CRV-2026-0144']?.profile;
  const mathExam = examDocs['Mathematics Term Diagnostic Test'];
  if (mathExam && amara) {
    const mathQs = questionDocsByExam['Mathematics Term Diagnostic Test'];
    const existing = await ExaminationAttempt.findOne({ examinationId: mathExam._id, studentId: amara._id }).lean();
    if (!existing) {
      const attempt = await ExaminationAttempt.create({
        examinationId: mathExam._id,
        studentId: amara._id,
        questionOrder: mathQs.map((q) => String(q._id)),
        startedAt: new Date('2026-10-22T09:05:00Z'),
        expiresAt: new Date('2026-10-22T09:35:00Z'),
        submittedAt: new Date('2026-10-22T09:24:00Z'),
        status: 'graded',
        objectiveScore: 10,
        subjectiveScore: 0,
        totalScore: 10,
        maxScore: 10,
        teacherFeedback: 'Clear mastery of algebraic factorization and coordinate gradients.',
        gradedBy: teachers[0]?.user?._id || adminUser._id,
      });
      await Answer.create([
        { attemptId: attempt._id, questionId: mathQs[0]._id, studentId: amara._id, selectedOption: 'x = 2, 3', isCorrect: true, marksAwarded: 5, maxMarks: 5 },
        { attemptId: attempt._id, questionId: mathQs[1]._id, studentId: amara._id, selectedOption: '3', isCorrect: true, marksAwarded: 5, maxMarks: 5 },
      ]);
    }
  }
  if (mathExam && zainab) {
    const mathQs = questionDocsByExam['Mathematics Term Diagnostic Test'];
    const existing = await ExaminationAttempt.findOne({ examinationId: mathExam._id, studentId: zainab._id }).lean();
    if (!existing) {
      const attempt = await ExaminationAttempt.create({
        examinationId: mathExam._id,
        studentId: zainab._id,
        questionOrder: mathQs.map((q) => String(q._id)),
        startedAt: new Date('2026-10-22T09:07:00Z'),
        expiresAt: new Date('2026-10-22T09:37:00Z'),
        submittedAt: new Date('2026-10-22T09:29:00Z'),
        status: 'graded',
        objectiveScore: 5,
        subjectiveScore: 0,
        totalScore: 5,
        maxScore: 10,
        teacherFeedback: 'Good work on quadratic roots; review gradient formula (y2-y1)/(x2-x1).',
        gradedBy: teachers[0]?.user?._id || adminUser._id,
      });
      await Answer.create([
        { attemptId: attempt._id, questionId: mathQs[0]._id, studentId: zainab._id, selectedOption: 'x = 2, 3', isCorrect: true, marksAwarded: 5, maxMarks: 5 },
        { attemptId: attempt._id, questionId: mathQs[1]._id, studentId: zainab._id, selectedOption: '4', isCorrect: false, marksAwarded: 0, maxMarks: 5 },
      ]);
    }
  }

  // Submitted (awaiting teacher grading) attempt for Physics
  const physExam = examDocs['SSS 2 Mid-Term Physics Assessment'];
  if (physExam && tunde) {
    const physQs = questionDocsByExam['SSS 2 Mid-Term Physics Assessment'];
    const existing = await ExaminationAttempt.findOne({ examinationId: physExam._id, studentId: tunde._id }).lean();
    if (!existing) {
      const attempt = await ExaminationAttempt.create({
        examinationId: physExam._id,
        studentId: tunde._id,
        questionOrder: physQs.map((q) => String(q._id)),
        startedAt: new Date('2026-12-01T09:10:00Z'),
        expiresAt: new Date('2026-12-01T09:40:00Z'),
        submittedAt: new Date('2026-12-01T09:32:00Z'),
        status: 'submitted',
        objectiveScore: 10,
        subjectiveScore: 0,
        totalScore: 10,
        maxScore: 15,
      });
      await Answer.create([
        { attemptId: attempt._id, questionId: physQs[0]._id, studentId: tunde._id, selectedOption: 'Volt (V)', isCorrect: true, marksAwarded: 2, maxMarks: 2 },
        { attemptId: attempt._id, questionId: physQs[1]._id, studentId: tunde._id, selectedOption: '12 N', isCorrect: true, marksAwarded: 3, maxMarks: 3 },
        { attemptId: attempt._id, questionId: physQs[2]._id, studentId: tunde._id, selectedOption: 'True', isCorrect: true, marksAwarded: 2, maxMarks: 2 },
        { attemptId: attempt._id, questionId: physQs[3]._id, studentId: tunde._id, responseText: 'elastic', isCorrect: true, marksAwarded: 3, maxMarks: 3 },
        { attemptId: attempt._id, questionId: physQs[4]._id, studentId: tunde._id, responseText: 'Force is proportional to rate of change of momentum (F=ma). Seatbelts increase stopping time to reduce force on passengers.', isCorrect: null, marksAwarded: 0, maxMarks: 5 },
      ]);
    }
  }

  // 5. Assignments & Submissions
  const assignmentDefs = [
    {
      title: 'Electromagnetism Lab Report & Problem Set',
      description: 'Complete the 6 circuit analysis problems and upload a clear PDF or scanned worksheet showing all Ohm’s Law derivations.',
      className: 'SSS 2',
      subjectCode: 'PHY',
      staffId: 'STF-2021-008',
      dueDate: '2026-12-10',
      maxScore: 20,
      status: 'active',
    },
    {
      title: 'Essay: Culture and Change in Things Fall Apart',
      description: 'Write a 500-word essay on how Chinua Achebe presents Igbo tradition and the coming of the missionaries and colonial rule.',
      className: 'SSS 2',
      subjectCode: 'LIT',
      staffId: 'STF-2022-014',
      dueDate: '2026-11-25',
      maxScore: 20,
      status: 'active',
    },
    {
      title: 'JSS 2 Basic Science: Renewable vs Non-Renewable Energy Chart',
      description: 'Draw and label 4 examples of renewable energy sources used in Nigeria with a short note on solar energy.',
      className: 'JSS 2',
      subjectCode: 'BSC',
      staffId: 'STF-2020-003',
      dueDate: '2026-12-12',
      maxScore: 20,
      status: 'active',
    },
    {
      title: 'JSS 1 Social Studies: My Family Tree & Cultural Heritage',
      description: 'Create a simple diagram of your extended family and list three traditional values practised in your community.',
      className: 'JSS 1',
      subjectCode: 'SOS',
      staffId: 'STF-2022-019',
      dueDate: '2026-12-05',
      maxScore: 15,
      status: 'active',
    },
    {
      title: 'JSS 3 Business Studies: Preparing a Petty Cash Book',
      description: 'Record the 10 provided school canteen transactions into a balanced petty cash book using the imprest system.',
      className: 'JSS 3',
      subjectCode: 'BUS',
      staffId: 'STF-2020-007',
      dueDate: '2026-12-08',
      maxScore: 20,
      status: 'active',
    },
    {
      title: 'SSS 1 Chemistry Practical: Separation Techniques',
      description: 'Describe how to separate a mixture of salt, sand and iron filings in the laboratory.',
      className: 'SSS 1',
      subjectCode: 'CHM',
      staffId: 'STF-2021-011',
      dueDate: '2026-12-09',
      maxScore: 20,
      status: 'active',
    },
    {
      title: 'SSS 3 WAEC Revision: Financial Accounting Trial Balance',
      description: 'Prepare a Trial Balance and Trading, Profit & Loss account from the given year-end figures.',
      className: 'SSS 3',
      subjectCode: 'ACC',
      staffId: 'STF-2020-007',
      dueDate: '2026-12-14',
      maxScore: 25,
      status: 'active',
    },
  ];

  const assignMap = {};
  for (const ad of assignmentDefs) {
    let doc = await Assignment.findOne({ title: ad.title, classId: classes[ad.className]._id }).lean();
    if (!doc) {
      doc = await Assignment.create({
        title: ad.title,
        description: ad.description,
        classId: classes[ad.className]._id,
        subjectId: subjects[ad.subjectCode]._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        teacherId: teacherByStaffId[ad.staffId]?.profile?._id || null,
        dueDate: ad.dueDate,
        maxScore: ad.maxScore,
        status: ad.status,
        isDemo: true,
      });
    }
    assignMap[ad.title] = doc;
  }

  const submissionDefs = [
    { assignTitle: 'Essay: Culture and Change in Things Fall Apart', studentId: 'CRV-2026-0142', content: 'Essay submitted discussing Okonkwo\'s fear of failure and the clash between Igbo tradition and the new religion.', score: 18, feedback: 'Good opening statement and clear examples from the text. Improve the links between your paragraphs.', status: 'graded', staffId: 'STF-2022-014' },
    { assignTitle: 'Essay: Culture and Change in Things Fall Apart', studentId: 'CRV-2026-0144', content: 'Detailed character analysis contrasting Okonkwo and Obierika during the arrival of the colonial administration.', score: 17, feedback: 'Strong textual evidence and balanced conclusion.', status: 'graded', staffId: 'STF-2022-014' },
    { assignTitle: 'Electromagnetism Lab Report & Problem Set', studentId: 'CRV-2026-0143', content: 'Completed all 6 Ohm’s Law problems with labelled circuit diagrams.', score: null, feedback: '', status: 'submitted', staffId: 'STF-2021-008' },
    { assignTitle: 'JSS 2 Basic Science: Renewable vs Non-Renewable Energy Chart', studentId: 'CRV-2026-0215', content: 'Chart covering solar, wind, hydro and biomass energy used across Nigeria.', score: 16, feedback: 'Neat diagrams and accurate solar energy notes.', status: 'graded', staffId: 'STF-2020-003' },
    { assignTitle: 'JSS 2 Basic Science: Renewable vs Non-Renewable Energy Chart', studentId: 'CRV-2026-0210', content: 'Submitted comparison table between fossil fuels and renewable sources.', score: null, feedback: '', status: 'submitted', staffId: 'STF-2020-003' },
    { assignTitle: 'SSS 1 Chemistry Practical: Separation Techniques', studentId: 'CRV-2026-0188', content: 'Used magnetic separation, dissolution, filtration and evaporation steps in sequence.', score: 19, feedback: 'Excellent scientific procedure.', status: 'graded', staffId: 'STF-2021-011' },
  ];
  for (const sd of submissionDefs) {
    const assignment = assignMap[sd.assignTitle];
    const stu = studentByCode[sd.studentId]?.profile;
    if (!assignment || !stu) continue;
    const exists = await AssignmentSubmission.findOne({ assignmentId: assignment._id, studentId: stu._id }).lean();
    if (!exists) {
      await AssignmentSubmission.create({
        assignmentId: assignment._id,
        studentId: stu._id,
        content: sd.content,
        score: sd.score,
        feedback: sd.feedback,
        status: sd.status,
        gradedBy: sd.status === 'graded' ? teacherByStaffId[sd.staffId]?.user?._id || adminUser._id : null,
      });
    }
  }

  // 6. Learning Materials
  const materialDefs = [
    { title: 'SSS 2 Physics: Waves, Optics & Electromagnetism Compendium', description: 'Comprehensive lecture notes, worked examples, and laboratory safety protocols for First Term.', subjectCode: 'PHY', className: 'SSS 2', staffId: 'STF-2021-008', fileType: 'guide' },
    { title: 'Computer Studies Revision Notes: Hardware, Software & Networks', description: 'Simple summary of input and output devices, memory, operating systems and computer networks.', subjectCode: 'CSC', className: 'SSS 2', staffId: 'STF-2020-003', fileType: 'guide' },
    { title: 'Essay Writing Guide: Letters, Articles & Narrative Essays', description: 'Formats and sample answers as tested in WAEC and NECO.', subjectCode: 'ENG', className: 'SSS 2', staffId: 'STF-2022-014', fileType: 'guide' },
    { title: 'JSS 1 Mathematics Workbook: Fractions, Decimals & Ratios', description: 'Practice exercises with worked examples for Basic 7 learners.', subjectCode: 'MTH', className: 'JSS 1', staffId: 'STF-2019-002', fileType: 'pdf' },
    { title: 'JSS 2 Basic Science Lab Manual: Ecosystems & Energy', description: 'Illustrated guide to junior secondary science experiments.', subjectCode: 'BSC', className: 'JSS 2', staffId: 'STF-2020-003', fileType: 'pdf' },
    { title: 'JSS 3 BECE Past Questions Pack (2022–2026)', description: 'Compiled objective and theory revision questions across core subjects.', subjectCode: 'MTH', className: 'JSS 3', staffId: 'STF-2019-002', fileType: 'pdf' },
    { title: 'SSS 1 Biology Notes: Cell Structure & Classification', description: 'Diagram sheets and summary notes on living organisms.', subjectCode: 'BIO', className: 'SSS 1', staffId: 'STF-2024-028', fileType: 'guide' },
    { title: 'SSS 3 WAEC Economics Key Formulas & Graphs', description: 'Elasticity, national income and market equilibrium quick-reference sheet.', subjectCode: 'ECN', className: 'SSS 3', staffId: 'STF-2022-019', fileType: 'pdf' },
  ];
  for (const md of materialDefs) {
    const exists = await LearningMaterial.findOne({ title: md.title, classId: classes[md.className]._id }).lean();
    if (!exists) {
      await LearningMaterial.create({
        title: md.title,
        description: md.description,
        subjectId: subjects[md.subjectCode]._id,
        classId: classes[md.className]._id,
        teacherId: teacherByStaffId[md.staffId]?.profile?._id || null,
        fileType: md.fileType,
        externalUrl: '',
        isDemo: true,
      });
    }
  }
}

async function ensureDemoCommunications(ctx, people) {
  const { classes } = ctx;
  const { adminUser, teachers, studentByCode, parents } = people;

  // Announcements
  const announcementDefs = [
    { title: '2027/2028 Admissions Open for JSS 1 & SSS 1', content: 'Parents and guardians can now apply online. Common Entrance and screening for JSS 1 and SSS 1 take place in February. Please have your child\'s primary school result and birth certificate ready.', category: 'admissions', targetRole: 'all', eventDate: '2027-01-20', location: 'Admissions Office & Online Portal', isPublic: true, isPinned: true, authorId: adminUser._id },
    { title: 'Crestview Students Win State JETS Science Competition', content: 'Our Senior Secondary JETS Club took first place with a solar-powered water pump designed for rural communities.', category: 'academic', targetRole: 'all', eventDate: '2026-11-18', location: 'Science Laboratory', isPublic: true, isPinned: false, authorId: adminUser._id },
    { title: 'Founders\' Day, Cultural Display & Prize-Giving Day', content: 'Join teachers, parents and our Old Students\' Association for cultural dances, drama, and the presentation of awards to our best-performing students.', category: 'event', targetRole: 'all', eventDate: '2026-12-12', location: 'School Assembly Hall', isPublic: true, isPinned: false, authorId: adminUser._id },
    { title: 'First Term Examination Timetable Published', content: 'Written and computer-based terminal examinations begin on Monday, December 7. Check your exam details on the portal and come with all your writing materials.', category: 'academic', targetRole: 'student', targetClassId: classes['SSS 2']._id, eventDate: '2026-12-07', location: 'Student Portal', isPublic: false, isPinned: true, authorId: teachers[0]?.user?._id || adminUser._id },
    { title: 'First Term PTA Open Day & Parent-Teacher Conference', content: 'All parents and guardians are invited to the First Term Open Day to review academic progress, inspect notebooks, and meet class teachers before terminal examinations.', category: 'event', targetRole: 'parent', eventDate: '2026-11-28', location: 'School Assembly Hall & Classrooms', isPublic: false, isPinned: true, authorId: adminUser._id },
    { title: 'Staff Moderation & Mark Entry Deadline', content: 'All subject teachers must complete continuous assessment and examination score entry for JSS 3 and SSS 3 before Friday at 4:00 PM for Principal review.', category: 'academic', targetRole: 'teacher', eventDate: '2026-12-11', location: 'Staff Common Room / Portal', isPublic: false, isPinned: true, authorId: adminUser._id },
    { title: 'Christmas & End-of-Year Holiday Notice', content: 'School closes for First Term on Friday, December 18, 2026 and resumes for Second Term on Monday, January 11, 2027. Wishing all families a restful break.', category: 'holiday', targetRole: 'all', eventDate: '2026-12-18', location: 'Campus Wide', isPublic: true, isPinned: false, authorId: adminUser._id },
    { title: 'Reminder: First Term Tuition & Bus Fee Clearance', content: 'Parents with outstanding balances are kindly encouraged to visit the bursary office or settle fees via bank transfer before examinations commence.', category: 'general', targetRole: 'parent', eventDate: '2026-12-04', location: 'Bursary Office', isPublic: false, isPinned: false, authorId: adminUser._id },
  ];
  for (const ad of announcementDefs) {
    const exists = await Announcement.findOne({ title: ad.title }).lean();
    if (!exists) {
      await Announcement.create(ad);
    }
  }

  // Notifications
  const amaraUser = studentByCode['CRV-2026-0142']?.user;
  const ngoziUser = parents[0]?.user;
  const notifDefs = [
    ...(amaraUser ? [
      { userId: amaraUser._id, title: 'New Examination Available: SSS 2 Mid-Term Physics Assessment', message: 'Mr. Daniel Okafor published a 30-minute Physics assessment. Complete it in the Online Examinations tab.', type: 'exam', link: '/portal/student/exams', isRead: false },
      { userId: amaraUser._id, title: 'First Term Report Card Published', message: 'Your 2026/2027 First Term digital report card is now available to view and download as PDF.', type: 'report_card', link: '/portal/student/report-cards', isRead: false },
      { userId: amaraUser._id, title: 'Assignment Graded: Things Fall Apart Essay (18/20)', message: 'Mrs. Bukola Ogunleye marked your Literature essay and posted feedback.', type: 'assignment', link: '/portal/student/assignments', isRead: true },
    ] : []),
    ...(ngoziUser ? [
      { userId: ngoziUser._id, title: 'Amara Nwosu · First Term Report Card Published', message: 'The official 2026/2027 First Term report card for Amara Nwosu (SSS 2 A) is ready to view and download.', type: 'report_card', link: '/portal/parent/report-cards', isRead: false },
      { userId: ngoziUser._id, title: 'PTA Open Day Reminder (Nov 28)', message: 'Join teachers this Saturday for the First Term Parent-Teacher Conference at Crestview Academy.', type: 'announcement', link: '/portal/announcements', isRead: false },
    ] : []),
    { userId: adminUser._id, title: '4 Admission Applications Pending Review', message: 'New online applications for JSS 1 and SSS 1 are waiting for screening schedule notes.', type: 'admissions', link: '/portal/admin/admissions', isRead: false },
    { userId: adminUser._id, title: 'JSS 3 Report Cards Ready for Approval', message: 'All JSS 3 First Term scores are compiled. Review comments and publish when ready.', type: 'report_card', link: '/portal/admin/results', isRead: false },
  ];
  for (const nd of notifDefs) {
    const exists = await Notification.findOne({ userId: nd.userId, title: nd.title }).lean();
    if (!exists) {
      await Notification.create(nd);
    }
  }

  // Admission Applications (10 realistic records across all statuses)
  const applicationDefs = [
    { applicationNumber: 'ADM-2027-001', applicantName: 'Chukwudubem Okafor', dateOfBirth: '2014-03-14', gender: 'Male', applyingClass: 'JSS 1', guardianName: 'Mr. Emeka Okafor', guardianEmail: 'e.okafor.parent@example.com', guardianPhone: '+234 803 444 1001', previousSchool: 'Corona Primary School, Gbagada', stateOfOrigin: 'Anambra', statement: 'Strong interest in Mathematics, robotics and football.', status: 'pending', notes: '' },
    { applicationNumber: 'ADM-2027-002', applicantName: 'Adebimpe Akinola', dateOfBirth: '2014-07-22', gender: 'Female', applyingClass: 'JSS 1', guardianName: 'Mrs. Bukky Akinola', guardianEmail: 'bukky.akinola@example.com', guardianPhone: '+234 805 444 1002', previousSchool: 'Greensprings Elementary, Anthony', stateOfOrigin: 'Oyo', statement: 'Active member of debate and choir clubs.', status: 'under_review', notes: 'Screening interview scheduled for Feb 6, 9:00 AM.' },
    { applicationNumber: 'ADM-2027-003', applicantName: 'Farida Bello', dateOfBirth: '2011-05-09', gender: 'Female', applyingClass: 'SSS 1', guardianName: 'Alhaji Haruna Bello', guardianEmail: 'h.bello@example.com', guardianPhone: '+234 807 444 1003', previousSchool: 'Lagos Model Junior College', stateOfOrigin: 'Kaduna', statement: 'Applying for the Science track with aspirations in Medicine.', status: 'accepted', notes: 'Passed screening exam with 84%. Offer letter dispatched.' },
    { applicationNumber: 'ADM-2027-004', applicantName: 'Ifeanyichukwu Nnadi', dateOfBirth: '2014-01-30', gender: 'Male', applyingClass: 'JSS 1', guardianName: 'Dr. Chinwe Nnadi', guardianEmail: 'chinwe.nnadi@example.com', guardianPhone: '+234 809 444 1004', previousSchool: 'St. Saviour\'s School, Ebute Metta', stateOfOrigin: 'Imo', statement: 'Top performer in primary science fair.', status: 'accepted', notes: 'Admission approved; awaiting acceptance fee.' },
    { applicationNumber: 'ADM-2027-005', applicantName: 'Oluwafemi Adewole', dateOfBirth: '2012-10-18', gender: 'Male', applyingClass: 'JSS 2', guardianName: 'Mr. Lanre Adewole', guardianEmail: 'lanre.adewole@example.com', guardianPhone: '+234 802 444 1005', previousSchool: 'Supreme Education Foundation', stateOfOrigin: 'Osun', statement: 'Transferring due to family relocation to Ikeja.', status: 'waitlisted', notes: 'JSS 2 Arm A & B currently near capacity; placed #1 on waitlist.' },
    { applicationNumber: 'ADM-2027-006', applicantName: 'Iniobong Akpabio', dateOfBirth: '2014-04-02', gender: 'Female', applyingClass: 'JSS 1', guardianName: 'Mrs. Ekaette Akpabio', guardianEmail: 'ekaette.a@example.com', guardianPhone: '+234 810 444 1006', previousSchool: 'Meadow Hall Primary', stateOfOrigin: 'Akwa Ibom', statement: 'Enjoys creative writing, music and swimming.', status: 'pending', notes: '' },
    { applicationNumber: 'ADM-2027-007', applicantName: 'Tijani Abdulsalam', dateOfBirth: '2011-08-11', gender: 'Male', applyingClass: 'SSS 1', guardianName: 'Mr. Musa Abdulsalam', guardianEmail: 'm.abdulsalam@example.com', guardianPhone: '+234 812 444 1007', previousSchool: 'Command Junior Secondary, Ikeja', stateOfOrigin: 'Kwara', statement: 'Interested in Commercial track and Financial Accounting.', status: 'under_review', notes: 'Reviewing BECE mock transcript.' },
    { applicationNumber: 'ADM-2027-008', applicantName: 'Osasere Osagie', dateOfBirth: '2013-12-25', gender: 'Female', applyingClass: 'JSS 1', guardianName: 'Mr. Bright Osagie', guardianEmail: 'b.osagie@example.com', guardianPhone: '+234 813 444 1008', previousSchool: 'Tender Age Nursery & Primary', stateOfOrigin: 'Edo', statement: 'Eager to learn French and ICT.', status: 'pending', notes: '' },
    { applicationNumber: 'ADM-2027-009', applicantName: 'Korede Shittu', dateOfBirth: '2010-09-07', gender: 'Male', applyingClass: 'SSS 2', guardianName: 'Mrs. Nike Shittu', guardianEmail: 'nike.shittu@example.com', guardianPhone: '+234 814 444 1009', previousSchool: 'Igbobi College Junior', stateOfOrigin: 'Lagos', statement: 'Seeking strong WAEC preparation in Further Mathematics and Physics.', status: 'waitlisted', notes: 'Pending mid-term assessment test result.' },
    { applicationNumber: 'ADM-2027-010', applicantName: 'Munachimso Agu', dateOfBirth: '2014-06-15', gender: 'Female', applyingClass: 'JSS 1', guardianName: 'Mrs. Ngozi Agu', guardianEmail: 'n.agu@example.com', guardianPhone: '+234 816 444 1010', previousSchool: 'Chrisland Primary, Opebi', stateOfOrigin: 'Enugu', statement: 'Passionate about athletics and reading.', status: 'pending', notes: '' },
  ];
  for (const app of applicationDefs) {
    const exists = await AdmissionApplication.findOne({ applicationNumber: app.applicationNumber }).lean();
    if (!exists) {
      await AdmissionApplication.create(app);
    }
  }

  // Contact Inquiries (8 realistic entries)
  const inquiryDefs = [
    { name: 'Mr. Rotimi Olawale', email: 'rotimi.olawale@example.com', phone: '+234 803 201 8801', subject: 'School Bus Route to Magodo Phase 2', message: 'Good day, please confirm if the air-conditioned shuttle bus covers Magodo Phase 2 and the exact morning pickup time.', status: 'new' },
    { name: 'Mrs. Nkemdilim Okeke', email: 'nkem.okeke@example.com', phone: '+234 805 201 8802', subject: 'Campus Tour Appointment', message: 'We would like to visit Crestview Academy next Tuesday morning with our daughter who is entering JSS 1.', status: 'new' },
    { name: 'Alhaji Suleiman Kano', email: 'suleiman.k@example.com', phone: '+234 807 201 8803', subject: 'Tuition Installment Payment Plan', message: 'Does the school accept two-installment payment plans for First Term tuition for siblings?', status: 'responded' },
    { name: 'Mrs. Ronke Adewale', email: 'ronke.adewale@example.com', phone: '+234 809 201 8804', subject: 'Scholarship Examination Dates', message: 'Please share the eligibility criteria and registration deadline for the merit scholarship program.', status: 'new' },
    { name: 'Mr. Patrick Umeh', email: 'p.umeh@example.com', phone: '+234 802 201 8805', subject: 'Science Laboratory & WAEC Practicals', message: 'Are SSS 3 students already registered for WAEC and NECO practicals on campus?', status: 'responded' },
    { name: 'Miss Sarah George', email: 'sarah.george@example.com', phone: '+234 810 201 8806', subject: 'After-School Coding & Robotics Club', message: 'Is the ICT coding club open to JSS 1 students and is there an additional fee?', status: 'new' },
    { name: 'Dr. Biodun Oyetunde', email: 'b.oyetunde@example.com', phone: '+234 812 201 8807', subject: 'Transcript Request for Transfer', message: 'Kindly advise on the turnaround time for official transcripts for a graduated student.', status: 'responded' },
    { name: 'Mrs. Peace Okafor', email: 'peace.okafor@example.com', phone: '+234 813 201 8808', subject: 'Uniform & Textbooks Pickup', message: 'Can new students collect their textbooks and sports wear during the orientation week?', status: 'new' },
  ];
  for (const inq of inquiryDefs) {
    const exists = await ContactInquiry.findOne({ email: inq.email, subject: inq.subject }).lean();
    if (!exists) {
      await ContactInquiry.create(inq);
    }
  }
}

async function ensureDemoFinance(ctx, people) {
  const { prevSession, currentSession, prevTerm, currentTerm, nextTerm, classes } = ctx;
  const { adminUser, students, studentByCode } = people;
  const actor = adminUser || { _id: null, fullName: 'System', role: 'admin' };

  // 1. Transportation configs (historical + current term)
  await TransportationConfig.findOneAndUpdate(
    { sessionId: prevSession._id, termId: prevTerm._id },
    {
      $set: {
        sessionId: prevSession._id,
        termId: prevTerm._id,
        oneWayAmount: 30000,
        twoWayAmount: 52000,
        description: 'Air-conditioned school bus shuttle within Ikeja, Opebi, Yaba & Surulere (2025/2026 rate)',
        isActive: true,
        updatedBy: adminUser?._id || null,
      },
    },
    { upsert: true, new: true }
  );

  await TransportationConfig.findOneAndUpdate(
    { sessionId: currentSession._id, termId: currentTerm._id },
    {
      $set: {
        sessionId: currentSession._id,
        termId: currentTerm._id,
        oneWayAmount: 35000,
        twoWayAmount: 60000,
        description: 'Air-conditioned school bus shuttle within Ikeja, Opebi, Yaba & Surulere',
        isActive: true,
        updatedBy: adminUser?._id || null,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Fee Structures (Preexisting: Exam Fees, CA Fee, Tuition Fees; Newly Enrolled: Uniform, Textbooks, Notebooks, Registration Levy, Tuition)
  const activeFeeSpecs = [
    { className: 'JSS 1', tuition: 118000, exam: 8000, ca: 5000, uniform: 18000, textbooks: 16000, notebooks: 6000, regLevy: 15000 },
    { className: 'JSS 2', tuition: 120000, exam: 8000, ca: 5000, uniform: 18000, textbooks: 16000, notebooks: 6000, regLevy: 15000 },
    { className: 'JSS 3', tuition: 125000, exam: 18000, ca: 6000, uniform: 18000, textbooks: 18000, notebooks: 7000, regLevy: 15000 },
    { className: 'SSS 1', tuition: 140000, exam: 12000, ca: 6000, uniform: 20000, textbooks: 20000, notebooks: 8000, regLevy: 15000 },
    { className: 'SSS 2', tuition: 145000, exam: 12000, ca: 6000, uniform: 20000, textbooks: 20000, notebooks: 8000, regLevy: 15000 },
    { className: 'SSS 3', tuition: 155000, exam: 35000, ca: 7000, uniform: 20000, textbooks: 22000, notebooks: 8000, regLevy: 15000 },
  ];

  const currentStructures = {};
  for (const spec of activeFeeSpecs) {
    const cls = classes[spec.className];
    let fs = await FeeStructure.findOne({
      classId: cls._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      studentType: 'preexisting',
      status: 'active',
    }).lean();
    if (!fs) {
      const items = [
        { id: crypto.randomUUID(), name: 'Exam Fees', description: '', category: 'exam', amount: spec.exam },
        { id: crypto.randomUUID(), name: 'CA Fee', description: '', category: 'ca', amount: spec.ca },
        { id: crypto.randomUUID(), name: 'Tuition Fees', description: '', category: 'tuition', amount: spec.tuition },
      ];
      const subtotal = items.reduce((s, i) => s + i.amount, 0);
      fs = await FeeStructure.create({
        classId: cls._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        studentType: 'preexisting',
        title: `${cls.name} ${currentTerm.name} Preexisting Fees`,
        items,
        subtotal,
        status: 'active',
        version: 1,
        dueDate: '2026-10-30',
        notes: 'Payable via bank transfer, POS, cheque, or school bursary office.',
        activatedAt: new Date().toISOString(),
        activatedBy: adminUser?._id || null,
        createdBy: adminUser?._id || null,
        updatedBy: adminUser?._id || null,
      });
    }
    currentStructures[spec.className] = fs;

    const existingNewFs = await FeeStructure.findOne({
      classId: cls._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      studentType: 'newly_enrolled',
      status: 'active',
    }).lean();
    if (!existingNewFs) {
      const newItems = [
        { id: crypto.randomUUID(), name: 'Uniform Fee', description: '', category: 'uniform', amount: spec.uniform },
        { id: crypto.randomUUID(), name: 'Textbooks Fee', description: '', category: 'textbooks', amount: spec.textbooks },
        { id: crypto.randomUUID(), name: 'Notebooks Fee', description: '', category: 'notebooks', amount: spec.notebooks },
        { id: crypto.randomUUID(), name: 'Registration Levy', description: '', category: 'registration_levy', amount: spec.regLevy },
        { id: crypto.randomUUID(), name: 'Tuition Fee', description: '', category: 'tuition', amount: spec.tuition },
      ];
      const newSubtotal = newItems.reduce((s, i) => s + i.amount, 0);
      await FeeStructure.create({
        classId: cls._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        studentType: 'newly_enrolled',
        title: `${cls.name} ${currentTerm.name} Newly Enrolled Fees`,
        items: newItems,
        subtotal: newSubtotal,
        status: 'active',
        version: 1,
        dueDate: '2026-10-30',
        notes: 'Payable via bank transfer, POS, cheque, or school bursary office.',
        activatedAt: new Date().toISOString(),
        activatedBy: adminUser?._id || null,
        createdBy: adminUser?._id || null,
        updatedBy: adminUser?._id || null,
      });
    }
  }

  // Historical active fee structures for SSS 2 & JSS 2 (2025/2026 Third Term)
  const prevStructures = {};
  for (const spec of [
    { className: 'JSS 2', tuition: 110000, ca: 4500, exam: 7000 },
    { className: 'SSS 2', tuition: 132000, ca: 5500, exam: 10000 },
  ]) {
    const cls = classes[spec.className];
    let fs = await FeeStructure.findOne({
      classId: cls._id,
      sessionId: prevSession._id,
      termId: prevTerm._id,
      studentType: 'preexisting',
      status: 'active',
    }).lean();
    if (!fs) {
      const items = [
        { id: crypto.randomUUID(), name: 'Exam Fees', description: '', category: 'exam', amount: spec.exam },
        { id: crypto.randomUUID(), name: 'CA Fee', description: '', category: 'ca', amount: spec.ca },
        { id: crypto.randomUUID(), name: 'Tuition Fees', description: '', category: 'tuition', amount: spec.tuition },
      ];
      const subtotal = items.reduce((s, i) => s + i.amount, 0);
      fs = await FeeStructure.create({
        classId: cls._id,
        sessionId: prevSession._id,
        termId: prevTerm._id,
        studentType: 'preexisting',
        title: `${cls.name} ${prevTerm.name} Preexisting Fees (2025/2026)`,
        items,
        subtotal,
        status: 'active',
        version: 1,
        dueDate: '2026-05-29',
        notes: 'Historical 2025/2026 Third Term fee schedule.',
        activatedAt: '2026-04-20T08:00:00.000Z',
        activatedBy: adminUser?._id || null,
        createdBy: adminUser?._id || null,
        updatedBy: adminUser?._id || null,
      });
    }
    prevStructures[spec.className] = fs;
  }

  // Draft fee structures for upcoming Second Term (to test draft -> activate flow)
  for (const className of ['JSS 1', 'SSS 1']) {
    const cls = classes[className];
    const exists = await FeeStructure.findOne({ classId: cls._id, sessionId: currentSession._id, termId: nextTerm._id }).lean();
    if (!exists) {
      const isSenior = className === 'SSS 1';
      const items = [
        { id: crypto.randomUUID(), name: 'Exam Fees', description: '', category: 'exam', amount: isSenior ? 12000 : 8000 },
        { id: crypto.randomUUID(), name: 'CA Fee', description: '', category: 'ca', amount: isSenior ? 6000 : 5000 },
        { id: crypto.randomUUID(), name: 'Tuition Fees', description: '', category: 'tuition', amount: isSenior ? 140000 : 118000 },
      ];
      await FeeStructure.create({
        classId: cls._id,
        sessionId: currentSession._id,
        termId: nextTerm._id,
        studentType: 'preexisting',
        title: `${cls.name} ${nextTerm.name} Preexisting Draft Fees`,
        items,
        subtotal: items.reduce((s, i) => s + i.amount, 0),
        status: 'draft',
        version: 1,
        dueDate: '2027-02-12',
        notes: 'Draft schedule pending management approval before Second Term resumption.',
        createdBy: adminUser?._id || null,
        updatedBy: adminUser?._id || null,
      });
    }
  }

  // 3. Student Fee Adjustments (discounts, exemptions, additional charges, 1 revoked)
  const adjustmentDefs = [
    { studentId: 'CRV-2026-0144', type: 'discount', label: 'Merit Scholarship (10% Tuition)', appliesTo: 'tuition', amountType: 'percentage', amount: 10, reason: 'Top 3 performance in previous session', status: 'approved' },
    { studentId: 'CRV-2026-0147', type: 'exemption', label: 'Staff Child Tuition Waiver (50%)', appliesTo: 'tuition', amountType: 'percentage', amount: 50, reason: 'Ward of Mr. Daniel Okafor (Physics Dept)', status: 'approved' },
    { studentId: 'CRV-2026-0215', type: 'discount', label: 'Sibling Discount (2nd Child)', appliesTo: 'tuition', amountType: 'fixed', amount: 15000, reason: 'Second enrolled ward in Nwosu family', status: 'approved' },
    { studentId: 'CRV-2026-0216', type: 'discount', label: 'Sibling Discount (2nd Child)', appliesTo: 'tuition', amountType: 'fixed', amount: 15000, reason: 'Second enrolled ward in Balogun family', status: 'approved' },
    { studentId: 'CRV-2026-0103', type: 'additional_charge', label: 'WAEC & NECO External Exam Registration', appliesTo: 'total', amountType: 'fixed', amount: 42000, reason: 'External SSCE examination registration fee', status: 'approved' },
    { studentId: 'CRV-2026-0189', type: 'exemption', label: 'Transport Fee Exemption', appliesTo: 'transportation', amountType: 'percentage', amount: 100, reason: 'Short-term parent carpool arrangement approved by admin', status: 'approved' },
    { studentId: 'CRV-2026-0145', type: 'additional_charge', label: 'Science Lab Glassware Replacement', appliesTo: 'total', amountType: 'fixed', amount: 6500, reason: 'Broken volumetric flask during Chemistry practical', status: 'approved' },
    { studentId: 'CRV-2026-0261', type: 'discount', label: 'Early Bird Payment Discount', appliesTo: 'total', amountType: 'fixed', amount: 10000, reason: 'Applied in error before payment window closed', status: 'revoked', revokedReason: 'Payment was not settled before early-bird deadline' },
  ];
  for (const ad of adjustmentDefs) {
    const stu = studentByCode[ad.studentId]?.profile;
    if (!stu) continue;
    const exists = await StudentFeeAdjustment.findOne({
      studentId: stu._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      label: ad.label,
    }).lean();
    if (!exists) {
      await StudentFeeAdjustment.create({
        studentId: stu._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        type: ad.type,
        label: ad.label,
        appliesTo: ad.appliesTo,
        amountType: ad.amountType,
        amount: ad.amount,
        reason: ad.reason,
        status: ad.status,
        approvedBy: adminUser?._id || null,
        approvedByName: adminUser?.fullName || 'Administrator',
        approvedAt: new Date().toISOString(),
        revokedBy: ad.status === 'revoked' ? adminUser?._id || null : null,
        revokedReason: ad.revokedReason || '',
        revokedAt: ad.status === 'revoked' ? new Date().toISOString() : null,
      });
    }
  }

  // 4. Generate Invoices for ALL active students in current term
  // Leave 2 SSS 3 students as draft invoices so admin can test issuing draft invoices
  const draftCodes = new Set(['CRV-2026-0105', 'CRV-2026-0106']);
  const currentInvoicesByCode = {};
  const activeStudents = students.filter((s) => s.profile.status === 'active');

  for (const s of activeStudents) {
    const stu = s.profile;
    const existing = await Invoice.findOne({
      studentId: stu._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      status: { $ne: 'void' },
    }).lean();
    if (existing) {
      currentInvoicesByCode[stu.studentId] = existing;
      continue;
    }
    const feeStructure = currentStructures[s.def.classKey];
    if (!feeStructure) continue;
    const inv = await createOrRefreshStudentInvoice({
      studentId: stu._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      feeStructure,
      issueNow: !draftCodes.has(stu.studentId),
      adminUser: actor,
      notifyStudent: false,
    });
    currentInvoicesByCode[stu.studentId] = inv;
  }

  // Historical invoices for SSS 2 & JSS 2 (2025/2026 Third Term)
  const prevInvoicesByCode = {};
  for (const s of activeStudents) {
    if (!['SSS 2', 'JSS 2'].includes(s.def.classKey)) continue;
    const stu = s.profile;
    const existing = await Invoice.findOne({
      studentId: stu._id,
      sessionId: prevSession._id,
      termId: prevTerm._id,
      status: { $ne: 'void' },
    }).lean();
    if (existing) {
      prevInvoicesByCode[stu.studentId] = existing;
      continue;
    }
    const feeStructure = prevStructures[s.def.classKey];
    if (!feeStructure) continue;
    const inv = await createOrRefreshStudentInvoice({
      studentId: stu._id,
      sessionId: prevSession._id,
      termId: prevTerm._id,
      feeStructure,
      issueNow: true,
      adminUser: actor,
      notifyStudent: false,
    });
    prevInvoicesByCode[stu.studentId] = inv;
  }

  // 5. Record Payments & Receipts (diverse methods, full, partial, multi-installment, historical, and 1 reversal)
  async function seedPaymentIfMissing({ key, studentCode, inv, fraction, amount, method, ref, date, purpose, category = 'school_fees', desc }) {
    const stu = studentByCode[studentCode]?.profile;
    if (!stu || !inv) return null;

    // Avoid duplicating payments from the legacy seed or previous runs
    const existingByKey = await Payment.findOne({ idempotencyKey: key }).lean();
    if (existingByKey) return existingByKey;
    if (ref) {
      const existingByRef = await Payment.findOne({ transactionReference: ref }).lean();
      if (existingByRef) return existingByRef;
    }

    const freshInv = await Invoice.findById(inv._id).lean();
    if (!freshInv || freshInv.status === 'paid' || freshInv.status === 'draft' || freshInv.balance <= 0) {
      return null;
    }

    const desired = amount != null ? roundMoney(amount) : roundMoney(freshInv.totalExpected * (fraction ?? 1));
    const payAmount = Math.min(roundMoney(freshInv.balance), desired);
    if (payAmount <= 0) return null;

    const result = await recordPaymentAndGenerateReceipt({
      studentId: stu._id,
      invoiceId: freshInv._id,
      sessionId: freshInv.sessionId,
      termId: freshInv.termId,
      purpose,
      purposeCategory: category,
      amount: payAmount,
      paymentMethod: method,
      transactionReference: ref || '',
      paymentDate: date,
      description: desc || '',
      idempotencyKey: key,
      adminUser: actor,
    });
    return result?.payment || null;
  }

  // Current Term Payments (2026/2027 First Term)
  const paymentPlan = [
    // Full payments
    { key: 'seed-t1-0142-full', studentCode: 'CRV-2026-0142', fraction: 1, method: 'bank_transfer', ref: 'GTB-20260918-88412', date: '2026-09-18', purpose: 'First Term School Fees & Transport', desc: 'Full term payment confirmed by bursary' },
    { key: 'seed-t1-0144-full', studentCode: 'CRV-2026-0144', fraction: 1, method: 'bank_transfer', ref: 'ZEN-20260920-44102', date: '2026-09-20', purpose: 'First Term Fees (Merit Scholarship Applied)', desc: 'Bank transfer verified against Zenith statement' },
    { key: 'seed-t1-0146-full', studentCode: 'CRV-2026-0146', fraction: 1, method: 'pos', ref: 'POS-20260921-10291', date: '2026-09-21', purpose: 'First Term School Fees', desc: 'Paid via bursary POS terminal' },
    { key: 'seed-t1-0188-full', studentCode: 'CRV-2026-0188', fraction: 1, method: 'bank_transfer', ref: 'FBN-20260919-77319', date: '2026-09-19', purpose: 'SSS 1 First Term Fees & Bus', desc: 'Full settlement via FirstBank transfer' },
    { key: 'seed-t1-0190-full', studentCode: 'CRV-2026-0190', fraction: 1, method: 'cheque', ref: 'CHQ-UBA-009841', date: '2026-09-23', purpose: 'SSS 1 First Term Fees', desc: 'Cleared manager cheque deposited at UBA' },
    { key: 'seed-t1-0215-full', studentCode: 'CRV-2026-0215', fraction: 1, method: 'bank_transfer', ref: 'GTB-20260918-88413', date: '2026-09-18', purpose: 'JSS 2 First Term Fees (Sibling Discount)', desc: 'Full settlement with sibling discount' },
    { key: 'seed-t1-0216-full', studentCode: 'CRV-2026-0216', fraction: 1, method: 'pos', ref: 'POS-20260925-10308', date: '2026-09-25', purpose: 'JSS 2 First Term Fees', desc: 'Debit card payment at bursary' },
    { key: 'seed-t1-0301-full', studentCode: 'CRV-2026-0301', fraction: 1, method: 'bank_transfer', ref: 'ACC-20260916-55201', date: '2026-09-16', purpose: 'JSS 1 Full Term Fees & Uniform', desc: 'Complete onboarding fee payment' },
    { key: 'seed-t1-0302-full', studentCode: 'CRV-2026-0302', fraction: 1, method: 'bank_transfer', ref: 'GTB-20260922-66190', date: '2026-09-22', purpose: 'JSS 1 Full Term Fees & Transport', desc: 'Confirmed transfer' },
    { key: 'seed-t1-0260-full', studentCode: 'CRV-2026-0260', fraction: 1, method: 'cash', ref: '', date: '2026-09-26', purpose: 'JSS 3 First Term Fees', desc: 'Cash receipt issued at bursary' },
    { key: 'seed-t1-0101-full', studentCode: 'CRV-2026-0101', fraction: 1, method: 'bank_transfer', ref: 'ZEN-20260917-90811', date: '2026-09-17', purpose: 'SSS 3 First Term Fees & Exam Levy', desc: 'Full settlement' },
    { key: 'seed-t1-0102-full', studentCode: 'CRV-2026-0102', fraction: 1, method: 'pos', ref: 'POS-20260927-10411', date: '2026-09-27', purpose: 'SSS 3 First Term Fees & Two-way Bus', desc: 'Paid via POS' },

    // Partial & multi-installment payments
    { key: 'seed-t1-0143-p1', studentCode: 'CRV-2026-0143', amount: 100000, method: 'cash', ref: '', date: '2026-09-24', purpose: 'First Term School Fees (Part Payment)', desc: 'First installment paid at bursary office' },
    { key: 'seed-t1-0143-p2', studentCode: 'CRV-2026-0143', amount: 50000, method: 'pos', ref: 'POS-20261015-10620', date: '2026-10-15', purpose: 'First Term School Fees (2nd Installment)', desc: 'Second installment via POS' },
    { key: 'seed-t1-0147-p1', studentCode: 'CRV-2026-0147', amount: 75000, method: 'bank_transfer', ref: 'GTB-20261003-22409', date: '2026-10-03', purpose: 'First Term Fees (Part Payment)', desc: 'Staff ward balance installment' },
    { key: 'seed-t1-0189-p1', studentCode: 'CRV-2026-0189', amount: 120000, method: 'bank_transfer', ref: 'UBA-20261005-33118', date: '2026-10-05', purpose: 'SSS 1 First Term Fees (1st Installment)', desc: 'Part payment received' },
    { key: 'seed-t1-0192-p1', studentCode: 'CRV-2026-0192', amount: 100000, method: 'cash', ref: '', date: '2026-10-07', purpose: 'SSS 1 Fees (Part Payment)', desc: 'Cash deposit at bursary' },
    { key: 'seed-t1-0210-p1', studentCode: 'CRV-2026-0210', amount: 110000, method: 'bank_transfer', ref: 'FBN-20261008-41203', date: '2026-10-08', purpose: 'JSS 2 Fees & Transport (Part Payment)', category: 'transportation', desc: 'First installment' },
    { key: 'seed-t1-0218-p1', studentCode: 'CRV-2026-0218', amount: 90000, method: 'pos', ref: 'POS-20261009-10715', date: '2026-10-09', purpose: 'JSS 2 First Term Deposit', desc: 'Partial payment via card' },
    { key: 'seed-t1-0261-p1', studentCode: 'CRV-2026-0261', amount: 120000, method: 'bank_transfer', ref: 'GTB-20261011-77521', date: '2026-10-11', purpose: 'JSS 3 Fees & Books (Part Payment)', category: 'books', desc: 'Books and partial tuition' },
    { key: 'seed-t1-0303-p1', studentCode: 'CRV-2026-0303', amount: 100000, method: 'cash', ref: '', date: '2026-10-12', purpose: 'JSS 1 Admission Term Part Payment', desc: 'Initial installment' },
    { key: 'seed-t1-0103-p1', studentCode: 'CRV-2026-0103', amount: 180000, method: 'bank_transfer', ref: 'ZEN-20261014-66320', date: '2026-10-14', purpose: 'SSS 3 Fees & WAEC Exam Part Payment', desc: 'Covers tuition portion; balance pending' },
  ];

  for (const pp of paymentPlan) {
    await seedPaymentIfMissing({
      ...pp,
      inv: currentInvoicesByCode[pp.studentCode],
    });
  }

  // Reversed payment example (for testing reversal audit trail & reversed receipt UI)
  const existingRevCheck = await Payment.findOne({ idempotencyKey: 'seed-t1-0148-reversed' }).lean();
  if (!existingRevCheck && currentInvoicesByCode['CRV-2026-0148']) {
    const revPay = await seedPaymentIfMissing({
      key: 'seed-t1-0148-reversed',
      studentCode: 'CRV-2026-0148',
      inv: currentInvoicesByCode['CRV-2026-0148'],
      amount: 100000,
      method: 'cheque',
      ref: 'CHQ-GTB-554019',
      date: '2026-10-02',
      purpose: 'First Term Fees (Cheque Deposit)',
      desc: 'Cheque awaiting bank clearing',
    });
    if (revPay) {
      await reversePaymentTransaction({
        paymentId: revPay._id,
        reason: 'Cheque returned unpaid by bank (insufficient funds). Parent notified to re-issue via bank transfer.',
        adminUser: actor,
      });
    }
  }

  // Historical Payments (2025/2026 Third Term) for period switching in Finance dashboards & reports
  const prevPaymentPlan = [
    { key: 'seed-prev-0142-full', studentCode: 'CRV-2026-0142', fraction: 1, method: 'bank_transfer', ref: 'GTB-20260504-11201', date: '2026-05-04', purpose: '2025/2026 Third Term Fees & Transport' },
    { key: 'seed-prev-0143-full', studentCode: 'CRV-2026-0143', fraction: 1, method: 'bank_transfer', ref: 'UBA-20260506-11202', date: '2026-05-06', purpose: '2025/2026 Third Term Fees' },
    { key: 'seed-prev-0144-full', studentCode: 'CRV-2026-0144', fraction: 1, method: 'pos', ref: 'POS-20260507-11203', date: '2026-05-07', purpose: '2025/2026 Third Term Fees' },
    { key: 'seed-prev-0145-part', studentCode: 'CRV-2026-0145', amount: 140000, method: 'cash', ref: '', date: '2026-05-12', purpose: '2025/2026 Third Term Fees (Part Payment)' },
    { key: 'seed-prev-0210-full', studentCode: 'CRV-2026-0210', fraction: 1, method: 'bank_transfer', ref: 'FBN-20260505-11205', date: '2026-05-05', purpose: '2025/2026 Third Term Fees & Transport' },
    { key: 'seed-prev-0215-full', studentCode: 'CRV-2026-0215', fraction: 1, method: 'bank_transfer', ref: 'GTB-20260504-11206', date: '2026-05-04', purpose: '2025/2026 Third Term Fees & Transport' },
    { key: 'seed-prev-0216-part', studentCode: 'CRV-2026-0216', amount: 120000, method: 'pos', ref: 'POS-20260514-11207', date: '2026-05-14', purpose: '2025/2026 Third Term Fees (Part Payment)' },
  ];
  for (const pp of prevPaymentPlan) {
    await seedPaymentIfMissing({
      ...pp,
      inv: prevInvoicesByCode[pp.studentCode],
    });
  }
}

async function ensureDemoAuditLogs(people) {
  const { adminUser, teachers } = people;
  const seedLogs = [
    { user: adminUser, action: 'UPDATE_SCHOOL_CONFIG', resource: 'SchoolConfig', details: 'Verified WAEC A1–F9 grading scale and 2026/2027 academic calendar' },
    { user: adminUser, action: 'ACTIVATE_FEE_STRUCTURE', resource: 'FeeStructure', details: 'Activated First Term fee schedules for JSS 1–3 and SSS 1–3' },
    { user: adminUser, action: 'APPROVE_ADJUSTMENT', resource: 'StudentFeeAdjustment', details: 'Approved 10% Merit Scholarship tuition discount for Zainab Bello (CRV-2026-0144)' },
    { user: adminUser, action: 'PUBLISH_REPORT_CARDS', resource: 'ReportCard', details: 'Published 2026/2027 First Term report cards for JSS 1, JSS 2, SSS 1 and SSS 2' },
    { user: teachers[0]?.user || adminUser, action: 'PUBLISH_EXAM', resource: 'Examination', details: 'Published SSS 2 Mid-Term Physics Assessment (30 min, 15 marks)' },
    { user: adminUser, action: 'REVIEW_ADMISSION', resource: 'AdmissionApplication', details: 'Marked Farida Bello (ADM-2027-003) as Accepted for SSS 1 Science' },
  ];
  for (const l of seedLogs) {
    const exists = await ActivityLog.findOne({ action: l.action, resource: l.resource, details: l.details }).lean();
    if (!exists) {
      await ActivityLog.create({
        userId: l.user?._id || null,
        userName: l.user?.fullName || 'System',
        role: l.user?.role || 'admin',
        action: l.action,
        resource: l.resource,
        details: l.details,
      });
    }
  }
}

export async function resetDemoDatabase() {
  if (env.IS_PROD) {
    throw new Error('Refusing to reset database when NODE_ENV=production.');
  }
  console.log('Resetting database for fresh seed...');
  if (isMongoConnected()) {
    for (const Model of ALL_MODELS_FOR_RESET) {
      await Model.deleteMany({});
    }
  } else {
    resetLocalDatabase();
  }
}

export async function ensureDemoDataSeeded({ reset = false } = {}) {
  if (reset) {
    await resetDemoDatabase();
  }

  console.log('Ensuring comprehensive Nigerian secondary school demo dataset (isDemo: true)...');
  const ctx = await ensureSchoolFoundation();
  const people = await ensureDemoUsersAndPeople(ctx);
  await ensureDemoAcademics(ctx, people);
  await ensureDemoCommunications(ctx, people);
  await ensureDemoFinance(ctx, people);
  await ensureDemoAuditLogs(people);

  const summary = {
    seeded: true,
    reset,
    counts: {
      classes: await ClassModel.countDocuments(),
      classArms: await ClassArm.countDocuments(),
      subjects: await Subject.countDocuments(),
      teachers: await Teacher.countDocuments(),
      students: await Student.countDocuments(),
      parents: await Parent.countDocuments(),
      attendance: await Attendance.countDocuments(),
      results: await Result.countDocuments(),
      reportCards: await ReportCard.countDocuments(),
      examinations: await Examination.countDocuments(),
      assignments: await Assignment.countDocuments(),
      submissions: await AssignmentSubmission.countDocuments(),
      learningMaterials: await LearningMaterial.countDocuments(),
      timetableEntries: await Timetable.countDocuments(),
      announcements: await Announcement.countDocuments(),
      admissions: await AdmissionApplication.countDocuments(),
      inquiries: await ContactInquiry.countDocuments(),
      feeStructures: await FeeStructure.countDocuments(),
      adjustments: await StudentFeeAdjustment.countDocuments(),
      invoices: await Invoice.countDocuments(),
      payments: await Payment.countDocuments(),
      receipts: await Receipt.countDocuments(),
    },
    demoLoginPassword: DEMO_PASSWORD,
    primaryAccounts: {
      admin: 'admin.demo@crestview.sch.ng',
      teacher: 'd.okafor@crestview.sch.ng',
      parent: 'ngozi.nwosu@parent.crestview.sch.ng',
      student: 'amara.nwosu@student.crestview.sch.ng',
    },
  };

  console.log('Demo dataset ready.');
  return summary;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const args = new Set(process.argv.slice(2));
  if (args.has('--help') || args.has('-h')) {
    console.log(`
Crestview Academy — Demo Data Seeder

Usage:
  npm run seed              Idempotently seed/top up demo school data (safe to run multiple times)
  npm run seed:reset        Wipe local/dev database and seed a fresh dataset (disabled in production)

Flags:
  --reset                   Clear all collections before seeding (blocked when NODE_ENV=production)
  --help, -h                Show this help message

Environment:
  DEMO_PASSWORD             Optional password for newly created demo accounts (default: Crestview@2026)
  MONGODB_URI               Optional MongoDB connection string (falls back to server/data/school_db.json)
`);
    process.exit(0);
  }

  const reset = args.has('--reset');
  if (reset && env.IS_PROD) {
    console.error('Error: --reset is disabled when NODE_ENV=production.');
    process.exit(1);
  }

  connectDB()
    .then(() => ensureDemoDataSeeded({ reset }))
    .then((res) => {
      console.log('Seed result:', JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
