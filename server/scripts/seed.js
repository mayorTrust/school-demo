import dns from 'node:dns';

dns.setServers(['8.8.8.8', '8.8.4.4']);

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB } from '../db/connect.js';
import {
  AcademicSession,
  Announcement,
  Assignment,
  AssignmentSubmission,
  Attendance,
  ClassArm,
  ClassModel,
  Enrollment,
  Examination,
  ExaminationAttempt,
  Answer,
  LearningMaterial,
  Notification,
  Question,
  ReportCard,
  Result,
  SchoolConfig,
  Student,
  Subject,
  Teacher,
  Term,
  Timetable,
  User,
} from '../models/index.js';
import { computeGrade, DEFAULT_GRADING_SCALE, generateClassReportCards } from '../services/gradingService.js';

function randomNonLoginHash() {
  return bcrypt.hashSync('Crestview@2026', 10);
}

export async function ensureDemoDataSeeded() {
  const existingClasses = await ClassModel.countDocuments();
  if (existingClasses > 0) {
    return { seeded: false, reason: 'already_populated' };
  }

  console.log('Seeding Nigerian secondary school demo dataset (isDemo: true)...');

  await SchoolConfig.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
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
        academicCalendar: [
          { title: 'First Term Resumption & Orientation', date: '2026-09-07', category: 'Term Date' },
          { title: 'Independence Day (Public Holiday)', date: '2026-10-01', category: 'Public Holiday' },
          { title: 'Mid-Term Tests', date: '2026-10-19', category: 'Examination' },
          { title: 'Inter-House Sports Competition', date: '2026-11-14', category: 'School Life' },
          { title: 'First Term Examinations Begin', date: '2026-12-07', category: 'Examination' },
          { title: 'Founders\' Day & Speech and Prize-Giving Day', date: '2026-12-12', category: 'School Life' },
          { title: 'First Term Closing & Report Cards', date: '2026-12-18', category: 'Term Date' },
          { title: 'Second Term Resumption', date: '2027-01-11', category: 'Term Date' },
        ],
        demoSeeded: true,
      },
    },
    { upsert: true, new: true }
  );

  // Academic Sessions
  const prevSession = await AcademicSession.create({
    name: '2025/2026',
    startDate: '2025-09-08',
    endDate: '2026-07-17',
    isCurrent: false,
  });

  const currentSession = await AcademicSession.create({
    name: '2026/2027',
    startDate: '2026-09-07',
    endDate: '2027-07-16',
    isCurrent: true,
  });

  // Terms
  const prevTerm = await Term.create({
    sessionId: prevSession._id,
    name: 'Third Term',
    startDate: '2026-04-20',
    endDate: '2026-07-17',
    nextResumptionDate: '2026-09-07',
    isCurrent: false,
  });

  const currentTerm = await Term.create({
    sessionId: currentSession._id,
    name: 'First Term',
    startDate: '2026-09-07',
    endDate: '2026-12-18',
    nextResumptionDate: '2027-01-11',
    isCurrent: true,
  });

  await Term.create({
    sessionId: currentSession._id,
    name: 'Second Term',
    startDate: '2027-01-11',
    endDate: '2027-04-02',
    nextResumptionDate: '2027-04-26',
    isCurrent: false,
  });

  // Classes JSS 1-3 & SSS 1-3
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
    const cls = await ClassModel.create(cd);
    classes[cd.name] = cls;
    const armA = await ClassArm.create({ name: 'A', classId: cls._id, capacity: 32 });
    const armB = await ClassArm.create({ name: 'B', classId: cls._id, capacity: 32 });
    arms[`${cd.name}-A`] = armA;
    arms[`${cd.name}-B`] = armB;
  }

  const allClassIds = Object.values(classes).map((c) => c._id);
  const seniorClassIds = [classes['SSS 1']._id, classes['SSS 2']._id, classes['SSS 3']._id];
  const juniorClassIds = [classes['JSS 1']._id, classes['JSS 2']._id, classes['JSS 3']._id];

  // Subjects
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
    subjects[sd.code] = await Subject.create(sd);
  }

  // Demo Admin User (for development demo sandbox)
  const demoAdminUser = await User.create({
    email: 'admin.demo@crestview.sch.ng',
    passwordHash: randomNonLoginHash(),
    fullName: 'Mrs. Folasade Adebayo (Demo Admin)',
    role: 'admin',
    isActive: true,
    isDemo: true,
  });

  // Demo Teachers
  const teacherProfilesData = [
    {
      email: 'd.okafor@crestview.sch.ng',
      fullName: 'Mr. Daniel Okafor',
      staffId: 'STF-2021-008',
      department: 'Sciences',
      qualification: 'B.Sc. (Ed) Physics, M.Ed.',
      phone: '+234 803 555 0121',
      assignedClasses: [classes['SSS 1']._id, classes['SSS 2']._id, classes['SSS 3']._id],
      assignedSubjects: [subjects['PHY']._id, subjects['MTH']._id, subjects['CHM']._id],
    },
    {
      email: 'b.ogunleye@crestview.sch.ng',
      fullName: 'Mrs. Bukola Ogunleye',
      staffId: 'STF-2022-014',
      department: 'Languages & Humanities',
      qualification: 'B.A. (Ed) English, M.Ed.',
      phone: '+234 806 555 0132',
      assignedClasses: [classes['JSS 2']._id, classes['SSS 1']._id, classes['SSS 2']._id],
      assignedSubjects: [subjects['ENG']._id, subjects['LIT']._id, subjects['CIV']._id],
    },
    {
      email: 's.adeyemi@crestview.sch.ng',
      fullName: 'Mr. Samuel Adeyemi',
      staffId: 'STF-2020-003',
      department: 'Technology & Commerce',
      qualification: 'B.Sc. Computer Science, PGDE',
      phone: '+234 802 555 0145',
      assignedClasses: [classes['JSS 2']._id, classes['JSS 3']._id, classes['SSS 2']._id],
      assignedSubjects: [subjects['CSC']._id, subjects['ECN']._id, subjects['BIO']._id],
    },
  ];

  const teachers = [];
  for (const td of teacherProfilesData) {
    const tUser = await User.create({
      email: td.email,
      passwordHash: randomNonLoginHash(),
      fullName: td.fullName,
      role: 'teacher',
      phone: td.phone,
      isActive: true,
      isDemo: true,
    });
    const tDoc = await Teacher.create({
      userId: tUser._id,
      staffId: td.staffId,
      fullName: td.fullName,
      email: td.email,
      department: td.department,
      qualification: td.qualification,
      assignedClasses: td.assignedClasses,
      assignedSubjects: td.assignedSubjects,
      phone: td.phone,
      isActive: true,
      isDemo: true,
    });
    teachers.push({ user: tUser, profile: tDoc });
  }

  // Assign class teacher for SSS 2 A
  await ClassArm.findByIdAndUpdate(arms['SSS 2-A']._id, {
    $set: { classTeacherId: teachers[0].profile._id },
  });

  // Demo Students
  const studentProfilesData = [
    {
      email: 'amara.nwosu@student.crestview.sch.ng',
      fullName: 'Amara Nwosu',
      studentId: 'CRV-2026-0142',
      gender: 'Female',
      dateOfBirth: '2009-08-19',
      classKey: 'SSS 2',
      armKey: 'SSS 2-A',
      admissionDate: '2022-09-12',
      guardianName: 'Mrs. Ngozi Nwosu',
      guardianPhone: '+234 803 741 2201',
      address: '42 Allen Avenue, Ikeja, Lagos',
    },
    {
      email: 'tunde.balogun@student.crestview.sch.ng',
      fullName: 'Tunde Balogun',
      studentId: 'CRV-2026-0143',
      gender: 'Male',
      dateOfBirth: '2009-11-03',
      classKey: 'SSS 2',
      armKey: 'SSS 2-A',
      admissionDate: '2022-09-12',
      guardianName: 'Mr. Kayode Balogun',
      guardianPhone: '+234 805 741 2202',
      address: '18 Bode Thomas Street, Surulere, Lagos',
    },
    {
      email: 'zainab.bello@student.crestview.sch.ng',
      fullName: 'Zainab Bello',
      studentId: 'CRV-2026-0144',
      gender: 'Female',
      dateOfBirth: '2010-02-11',
      classKey: 'SSS 2',
      armKey: 'SSS 2-A',
      admissionDate: '2022-09-12',
      guardianName: 'Alhaji Musa Bello',
      guardianPhone: '+234 807 741 2203',
      address: '9 Opebi Road, Ikeja, Lagos',
    },
    {
      email: 'emeka.eze@student.crestview.sch.ng',
      fullName: 'Emeka Eze',
      studentId: 'CRV-2026-0145',
      gender: 'Male',
      dateOfBirth: '2009-06-27',
      classKey: 'SSS 2',
      armKey: 'SSS 2-A',
      admissionDate: '2022-09-14',
      guardianName: 'Mrs. Ifeoma Eze',
      guardianPhone: '+234 809 741 2204',
      address: '77 Isaac John Street, GRA, Ikeja, Lagos',
    },
    {
      email: 'blessing.udoh@student.crestview.sch.ng',
      fullName: 'Blessing Udoh',
      studentId: 'CRV-2026-0188',
      gender: 'Female',
      dateOfBirth: '2010-09-05',
      classKey: 'SSS 1',
      armKey: 'SSS 1-A',
      admissionDate: '2023-09-11',
      guardianName: 'Mr. Effiong Udoh',
      guardianPhone: '+234 802 741 3310',
      address: '301 Herbert Macaulay Way, Yaba, Lagos',
    },
    {
      email: 'ibrahim.danjuma@student.crestview.sch.ng',
      fullName: 'Ibrahim Danjuma',
      studentId: 'CRV-2026-0210',
      gender: 'Male',
      dateOfBirth: '2012-03-17',
      classKey: 'JSS 2',
      armKey: 'JSS 2-A',
      admissionDate: '2025-09-08',
      guardianName: 'Mrs. Aisha Danjuma',
      guardianPhone: '+234 810 741 4405',
      address: '15 Kudirat Abiola Way, Oregun, Ikeja, Lagos',
    },
  ];

  const students = [];
  for (const sd of studentProfilesData) {
    const sUser = await User.create({
      email: sd.email,
      passwordHash: randomNonLoginHash(),
      fullName: sd.fullName,
      role: 'student',
      isActive: true,
      isDemo: true,
    });
    const sDoc = await Student.create({
      userId: sUser._id,
      studentId: sd.studentId,
      fullName: sd.fullName,
      email: sd.email,
      gender: sd.gender,
      dateOfBirth: sd.dateOfBirth,
      classId: classes[sd.classKey]._id,
      armId: arms[sd.armKey]._id,
      sessionId: currentSession._id,
      currentTermId: currentTerm._id,
      admissionDate: sd.admissionDate,
      address: sd.address,
      guardianName: sd.guardianName,
      guardianPhone: sd.guardianPhone,
      status: 'active',
      isDemo: true,
    });
    await Enrollment.create({
      studentId: sDoc._id,
      classId: classes[sd.classKey]._id,
      armId: arms[sd.armKey]._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      status: 'enrolled',
    });
    students.push({ user: sUser, profile: sDoc });
  }

  // Attendance history (15 school days in Nov 2026 for SSS 2 A)
  const sss2Students = students.filter((s) => String(s.profile.classId) === String(classes['SSS 2']._id));
  const schoolDates = [
    '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06',
    '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13',
    '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20',
  ];

  const attendanceDocs = [];
  for (let dIdx = 0; dIdx < schoolDates.length; dIdx++) {
    const date = schoolDates[dIdx];
    for (let sIdx = 0; sIdx < sss2Students.length; sIdx++) {
      const stu = sss2Students[sIdx].profile;
      let status = 'present';
      if (sIdx === 0 && dIdx === 6) status = 'late';
      if (sIdx === 0 && dIdx === 11) status = 'excused';
      if (sIdx === 1 && (dIdx === 3 || dIdx === 9)) status = 'absent';
      if (sIdx === 2 && dIdx === 4) status = 'late';
      if (sIdx === 3 && (dIdx === 1 || dIdx === 7 || dIdx === 13)) status = 'absent';
      attendanceDocs.push({
        studentId: stu._id,
        classId: classes['SSS 2']._id,
        armId: arms['SSS 2-A']._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        date,
        status,
        remark: status === 'excused' ? 'Represented the school at an inter-school quiz competition' : '',
        recordedBy: teachers[0].user._id,
      });
    }
  }
  await Attendance.create(attendanceDocs);

  // Results for SSS 2 (Current Term & Historical Term)
  const sss2Subjects = [
    subjects['MTH'],
    subjects['ENG'],
    subjects['PHY'],
    subjects['CHM'],
    subjects['BIO'],
    subjects['CSC'],
    subjects['ECN'],
    subjects['CIV'],
  ];

  const scorePresetsCurrent = [
    [18, 17, 52], // Amara avg ~87
    [15, 14, 44], // Ethan avg ~73
    [17, 16, 49], // Zainab avg ~82
    [13, 12, 37], // Liam avg ~62
  ];

  const scorePresetsPrev = [
    [17, 16, 49],
    [14, 13, 41],
    [16, 15, 47],
    [12, 11, 35],
  ];

  for (let sIdx = 0; sIdx < sss2Students.length; sIdx++) {
    const stu = sss2Students[sIdx].profile;
    const [baseCa, baseTest, baseExam] = scorePresetsCurrent[sIdx];
    const [prevCa, prevTest, prevExam] = scorePresetsPrev[sIdx];

    for (let subIdx = 0; subIdx < sss2Subjects.length; subIdx++) {
      const subj = sss2Subjects[subIdx];
      const variance = (subIdx % 4) - 1;
      const ca = Math.min(20, Math.max(8, baseCa + variance));
      const test = Math.min(20, Math.max(8, baseTest + (subIdx % 3) - 1));
      const exam = Math.min(60, Math.max(25, baseExam + ((subIdx * 2) % 7) - 3));
      const total = ca + test + exam;
      const { grade, remark } = computeGrade(total, DEFAULT_GRADING_SCALE);

      await Result.create({
        studentId: stu._id,
        subjectId: subj._id,
        classId: classes['SSS 2']._id,
        armId: arms['SSS 2-A']._id,
        sessionId: currentSession._id,
        termId: currentTerm._id,
        caScore: ca,
        testScore: test,
        examScore: exam,
        totalScore: total,
        grade,
        remark,
        isPublished: true,
        locked: true,
        updatedBy: teachers[0].user._id,
      });

      // Historical 2025/2026 Third Term (in SSS 1 -> stored for history)
      const pCa = Math.min(20, Math.max(8, prevCa + variance));
      const pTest = Math.min(20, Math.max(8, prevTest + (subIdx % 2)));
      const pExam = Math.min(60, Math.max(24, prevExam + ((subIdx * 3) % 6) - 2));
      const pTotal = pCa + pTest + pExam;
      const pGrade = computeGrade(pTotal, DEFAULT_GRADING_SCALE);

      await Result.create({
        studentId: stu._id,
        subjectId: subj._id,
        classId: classes['SSS 2']._id,
        armId: arms['SSS 2-A']._id,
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
        updatedBy: demoAdminUser._id,
      });
    }
  }

  // Generate Published Report Cards for both terms
  await generateClassReportCards({
    classId: classes['SSS 2']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    approvedBy: demoAdminUser._id,
    publish: true,
  });

  await generateClassReportCards({
    classId: classes['SSS 2']._id,
    sessionId: prevSession._id,
    termId: prevTerm._id,
    approvedBy: demoAdminUser._id,
    publish: true,
  });

  // Online Examinations & Tests
  const physicsExam = await Examination.create({
    title: 'SSS 2 Mid-Term Physics Assessment',
    type: 'examination',
    classId: classes['SSS 2']._id,
    subjectId: subjects['PHY']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    teacherId: teachers[0].profile._id,
    instructions:
      'Answer all 5 questions within 30 minutes. Objective questions are marked automatically when you submit; the short-answer question will be marked by your Physics teacher.',
    examDate: '2026-12-01',
    startTime: '00:00',
    endTime: '23:59',
    durationMinutes: 30,
    totalMarks: 15,
    randomizeQuestions: true,
    randomizeOptions: true,
    status: 'published',
    resultsPublished: false,
    isDemo: true,
  });

  await Question.create([
    {
      examinationId: physicsExam._id,
      type: 'mcq',
      prompt: 'Which SI unit is used to measure electric potential difference between two points in a circuit?',
      options: ['Ampere (A)', 'Volt (V)', 'Ohm (Ω)', 'Watt (W)'],
      correctAnswer: 'Volt (V)',
      marks: 2,
      order: 1,
    },
    {
      examinationId: physicsExam._id,
      type: 'mcq',
      prompt: 'An object of mass 4 kg accelerates uniformly at 3 m/s². What net force acts on the object?',
      options: ['7 N', '12 N', '1.33 N', '24 N'],
      correctAnswer: '12 N',
      marks: 3,
      order: 2,
    },
    {
      examinationId: physicsExam._id,
      type: 'true_false',
      prompt: 'Light waves are transverse electromagnetic waves that can propagate through a vacuum.',
      options: ['True', 'False'],
      correctAnswer: 'True',
      marks: 2,
      order: 3,
    },
    {
      examinationId: physicsExam._id,
      type: 'fill_gap',
      prompt: 'According to Hooke’s Law, extension is directly proportional to the applied force provided the ______ limit is not exceeded.',
      options: [],
      correctAnswer: 'elastic',
      marks: 3,
      order: 4,
    },
    {
      examinationId: physicsExam._id,
      type: 'short_answer',
      prompt: 'State Newton’s Second Law of Motion and explain one everyday safety application in vehicles.',
      options: [],
      correctAnswer: '',
      marks: 5,
      order: 5,
    },
  ]);

  const csQuiz = await Examination.create({
    title: 'Computer Studies Weekly Test: Hardware & Software',
    type: 'test',
    classId: classes['SSS 2']._id,
    subjectId: subjects['CSC']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    teacherId: teachers[2].profile._id,
    instructions: 'Answer all 4 questions. Your answers are saved automatically as you move between questions.',
    examDate: '2026-12-01',
    startTime: '00:00',
    endTime: '23:59',
    durationMinutes: 20,
    totalMarks: 10,
    randomizeQuestions: false,
    randomizeOptions: true,
    status: 'published',
    resultsPublished: false,
    isDemo: true,
  });

  await Question.create([
    {
      examinationId: csQuiz._id,
      type: 'mcq',
      prompt: 'Which of the following is an output device?',
      options: ['Keyboard', 'Mouse', 'Monitor', 'Scanner'],
      correctAnswer: 'Monitor',
      marks: 2,
      order: 1,
    },
    {
      examinationId: csQuiz._id,
      type: 'mcq',
      prompt: 'Which part of the computer is often called its "brain" because it carries out instructions?',
      options: ['Hard disk', 'CPU', 'Power supply', 'Speaker'],
      correctAnswer: 'CPU',
      marks: 3,
      order: 2,
    },
    {
      examinationId: csQuiz._id,
      type: 'true_false',
      prompt: 'RAM is volatile memory: its contents are lost when the computer is switched off.',
      options: ['True', 'False'],
      correctAnswer: 'True',
      marks: 2,
      order: 3,
    },
    {
      examinationId: csQuiz._id,
      type: 'essay',
      prompt: 'Explain the difference between system software and application software. Give two examples of each.',
      options: [],
      correctAnswer: '',
      marks: 3,
      order: 4,
    },
  ]);

  // Already-completed Math diagnostic exam with released results
  const mathExam = await Examination.create({
    title: 'Mathematics Term Diagnostic Test',
    type: 'test',
    classId: classes['SSS 2']._id,
    subjectId: subjects['MTH']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    teacherId: teachers[0].profile._id,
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
    isDemo: true,
  });

  const mathQ1 = await Question.create({
    examinationId: mathExam._id,
    type: 'mcq',
    prompt: 'What are the roots of the quadratic equation x² - 5x + 6 = 0?',
    options: ['x = 2, 3', 'x = -2, -3', 'x = 1, 6', 'x = -1, 6'],
    correctAnswer: 'x = 2, 3',
    marks: 5,
    order: 1,
  });

  const mathQ2 = await Question.create({
    examinationId: mathExam._id,
    type: 'mcq',
    prompt: 'What is the gradient of the line passing through (1, 2) and (4, 11)?',
    options: ['2', '3', '4', '9'],
    correctAnswer: '3',
    marks: 5,
    order: 2,
  });

  const amara = students[0].profile;
  const completedAttempt = await ExaminationAttempt.create({
    examinationId: mathExam._id,
    studentId: amara._id,
    questionOrder: [String(mathQ1._id), String(mathQ2._id)],
    startedAt: new Date('2026-10-22T09:05:00Z'),
    expiresAt: new Date('2026-10-22T09:35:00Z'),
    submittedAt: new Date('2026-10-22T09:24:00Z'),
    status: 'graded',
    objectiveScore: 10,
    subjectiveScore: 0,
    totalScore: 10,
    maxScore: 10,
    teacherFeedback: 'Clear mastery of algebraic factorization and coordinate gradients.',
    gradedBy: teachers[0].user._id,
  });

  await Answer.create([
    {
      attemptId: completedAttempt._id,
      questionId: mathQ1._id,
      studentId: amara._id,
      selectedOption: 'x = 2, 3',
      isCorrect: true,
      marksAwarded: 5,
      maxMarks: 5,
    },
    {
      attemptId: completedAttempt._id,
      questionId: mathQ2._id,
      studentId: amara._id,
      selectedOption: '3',
      isCorrect: true,
      marksAwarded: 5,
      maxMarks: 5,
    },
  ]);

  // Assignments & Learning Materials
  const assign1 = await Assignment.create({
    title: 'Electromagnetism Lab Report & Problem Set',
    description:
      'Complete the 6 circuit analysis problems and upload a clear PDF or scanned worksheet showing all Ohm’s Law derivations.',
    classId: classes['SSS 2']._id,
    subjectId: subjects['PHY']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    teacherId: teachers[0].profile._id,
    dueDate: '2026-12-10',
    maxScore: 20,
    status: 'active',
    isDemo: true,
  });

  const assign2 = await Assignment.create({
    title: 'Essay: Culture and Change in Things Fall Apart',
    description:
      'Write a 500-word essay on how Chinua Achebe presents Igbo tradition and the coming of the missionaries and colonial rule. Support your points with examples from the text.',
    classId: classes['SSS 2']._id,
    subjectId: subjects['LIT']._id,
    sessionId: currentSession._id,
    termId: currentTerm._id,
    teacherId: teachers[1].profile._id,
    dueDate: '2026-11-25',
    maxScore: 20,
    status: 'active',
    isDemo: true,
  });

  await AssignmentSubmission.create({
    assignmentId: assign2._id,
    studentId: amara._id,
    content: 'Essay submitted discussing Okonkwo\'s fear of failure and the clash between Igbo tradition and the new religion.',
    score: 18,
    feedback: 'Good opening statement and clear examples from the text. Improve the links between your paragraphs.',
    status: 'graded',
    gradedBy: teachers[1].user._id,
  });

  await LearningMaterial.create([
    {
      title: 'SSS 2 Physics: Waves, Optics & Electromagnetism Compendium',
      description: 'Comprehensive lecture notes, worked examples, and laboratory safety protocols for First Term.',
      subjectId: subjects['PHY']._id,
      classId: classes['SSS 2']._id,
      teacherId: teachers[0].profile._id,
      fileType: 'guide',
      externalUrl: '',
      isDemo: true,
    },
    {
      title: 'Computer Studies Revision Notes: Hardware, Software & Networks',
      description: 'Simple summary of input and output devices, memory, operating systems and computer networks.',
      subjectId: subjects['CSC']._id,
      classId: classes['SSS 2']._id,
      teacherId: teachers[2].profile._id,
      fileType: 'guide',
      externalUrl: '',
      isDemo: true,
    },
    {
      title: 'Essay Writing Guide: Letters, Articles & Narrative Essays',
      description: 'Formats and sample answers for formal and informal letters, articles, speeches and argumentative essays as tested in WAEC and NECO.',
      subjectId: subjects['ENG']._id,
      classId: classes['SSS 2']._id,
      teacherId: teachers[1].profile._id,
      fileType: 'guide',
      externalUrl: '',
      isDemo: true,
    },
  ]);

  // Timetable for SSS 2 A
  const timetableEntries = [
    { dayOfWeek: 'Monday', startTime: '08:00', endTime: '09:00', subject: 'MTH', teacherIdx: 0, room: 'Block A · 201' },
    { dayOfWeek: 'Monday', startTime: '09:15', endTime: '10:15', subject: 'ENG', teacherIdx: 1, room: 'Block B · 104' },
    { dayOfWeek: 'Monday', startTime: '10:45', endTime: '11:45', subject: 'PHY', teacherIdx: 0, room: 'Science Lab 1' },
    { dayOfWeek: 'Tuesday', startTime: '08:00', endTime: '09:00', subject: 'CSC', teacherIdx: 2, room: 'ICT Laboratory' },
    { dayOfWeek: 'Tuesday', startTime: '09:15', endTime: '10:15', subject: 'CHM', teacherIdx: 0, room: 'Chemistry Lab' },
    { dayOfWeek: 'Tuesday', startTime: '11:00', endTime: '12:00', subject: 'ECN', teacherIdx: 2, room: 'Block A · 204' },
    { dayOfWeek: 'Wednesday', startTime: '08:00', endTime: '09:00', subject: 'BIO', teacherIdx: 2, room: 'Biology Lab' },
    { dayOfWeek: 'Wednesday', startTime: '09:15', endTime: '10:15', subject: 'MTH', teacherIdx: 0, room: 'Block A · 201' },
    { dayOfWeek: 'Wednesday', startTime: '10:45', endTime: '11:45', subject: 'LIT', teacherIdx: 1, room: 'School Library' },
    { dayOfWeek: 'Thursday', startTime: '08:00', endTime: '09:00', subject: 'PHY', teacherIdx: 0, room: 'Science Lab 1' },
    { dayOfWeek: 'Thursday', startTime: '09:15', endTime: '10:15', subject: 'CIV', teacherIdx: 1, room: 'Block B · 108' },
    { dayOfWeek: 'Thursday', startTime: '11:00', endTime: '12:00', subject: 'CSC', teacherIdx: 2, room: 'ICT Laboratory' },
    { dayOfWeek: 'Friday', startTime: '08:00', endTime: '09:00', subject: 'ENG', teacherIdx: 1, room: 'Block B · 104' },
    { dayOfWeek: 'Friday', startTime: '09:15', endTime: '10:15', subject: 'MTH', teacherIdx: 0, room: 'Block A · 201' },
    { dayOfWeek: 'Friday', startTime: '10:45', endTime: '11:45', subject: 'ECN', teacherIdx: 2, room: 'Block A · 204' },
  ];

  await Timetable.create(
    timetableEntries.map((t) => ({
      classId: classes['SSS 2']._id,
      armId: arms['SSS 2-A']._id,
      subjectId: subjects[t.subject]._id,
      teacherId: teachers[t.teacherIdx].profile._id,
      sessionId: currentSession._id,
      termId: currentTerm._id,
      dayOfWeek: t.dayOfWeek,
      startTime: t.startTime,
      endTime: t.endTime,
      room: t.room,
      type: 'lesson',
    }))
  );

  // Announcements (Public News/Events + Internal)
  await Announcement.create([
    {
      title: '2027/2028 Admissions Open for JSS 1 & SSS 1',
      content:
        'Parents and guardians can now apply online. Common Entrance and screening for JSS 1 and SSS 1 take place in February. Please have your child\'s primary school result and birth certificate ready.',
      category: 'admissions',
      targetRole: 'all',
      eventDate: '2027-01-20',
      location: 'Admissions Office & Online Portal',
      isPublic: true,
      isPinned: true,
      authorId: demoAdminUser._id,
    },
    {
      title: 'Crestview Students Win State JETS Science Competition',
      content:
        'Our Senior Secondary JETS Club (Junior Engineers, Technicians and Scientists) took first place with a solar-powered water pump designed for rural communities.',
      category: 'academic',
      targetRole: 'all',
      eventDate: '2026-11-18',
      location: 'Science Laboratory',
      isPublic: true,
      isPinned: false,
      authorId: demoAdminUser._id,
    },
    {
      title: 'Founders\' Day, Cultural Display & Prize-Giving Day',
      content:
        'Join teachers, parents and our Old Students\' Association for cultural dances, drama, and the presentation of awards to our best-performing students.',
      category: 'event',
      targetRole: 'all',
      eventDate: '2026-12-12',
      location: 'School Assembly Hall',
      isPublic: true,
      isPinned: false,
      authorId: demoAdminUser._id,
    },
    {
      title: 'First Term Examination Timetable Published',
      content:
        'Written and computer-based terminal examinations begin on Monday, December 7. Check your exam details on the portal and come with all your writing materials.',
      category: 'academic',
      targetRole: 'student',
      targetClassId: classes['SSS 2']._id,
      eventDate: '2026-12-07',
      location: 'Student Portal',
      isPublic: false,
      isPinned: true,
      authorId: teachers[0].user._id,
    },
  ]);

  // Notifications for Amara Nwosu
  await Notification.create([
    {
      userId: students[0].user._id,
      title: 'New Examination Available: SSS 2 Mid-Term Physics Assessment',
      message: 'Mr. Daniel Okafor published a 30-minute Physics assessment. Complete it in the Online Examinations tab.',
      type: 'exam',
      link: '/portal/student/exams',
      isRead: false,
    },
    {
      userId: students[0].user._id,
      title: 'First Term Report Card Published',
      message: 'Your 2026/2027 First Term digital report card is now available to view and download as PDF.',
      type: 'report_card',
      link: '/portal/student/report-cards',
      isRead: false,
    },
    {
      userId: students[0].user._id,
      title: 'Assignment Graded: Things Fall Apart Essay (18/20)',
      message: 'Mrs. Bukola Ogunleye marked your Literature essay and posted feedback.',
      type: 'assignment',
      link: '/portal/student/assignments',
      isRead: true,
    },
  ]);

  console.log('Demo dataset seeded successfully.');
  return { seeded: true };
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  connectDB()
    .then(() => ensureDemoDataSeeded())
    .then((res) => {
      console.log('Seed result:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
