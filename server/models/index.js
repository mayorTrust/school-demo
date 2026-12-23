import mongoose from 'mongoose';
import { getModel } from '../db/connect.js';

const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    role: { type: String, enum: ['student', 'teacher', 'parent', 'admin'], required: true, index: true },
    isActive: { type: Boolean, default: true },
    avatarUrl: { type: String, default: '' },
    phone: { type: String, default: '' },
    isDemo: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const StudentSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    studentId: { type: String, required: true, unique: true, index: true },
    firstName: { type: String, default: '', trim: true },
    lastName: { type: String, default: '', trim: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], default: 'Female' },
    dateOfBirth: { type: String, default: '2010-05-14' },
    age: { type: Number, default: null },
    classId: { type: ObjectId, ref: 'Class', index: true },
    armId: { type: ObjectId, ref: 'ClassArm', index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', index: true },
    currentTermId: { type: ObjectId, ref: 'Term' },
    transportationOption: {
      type: String,
      enum: ['none', 'one_way', 'two_way'],
      default: 'none',
      index: true,
    },
    enrollmentType: {
      type: String,
      enum: ['preexisting', 'newly_enrolled'],
      default: 'preexisting',
      index: true,
    },
    admissionDate: { type: String, default: '2024-09-09' },
    address: { type: String, default: '' },
    guardianName: { type: String, default: '' },
    guardianPhone: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    status: { type: String, enum: ['active', 'graduated', 'transferred', 'withdrawn'], default: 'active', index: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const TeacherSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    staffId: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    department: { type: String, default: 'Sciences' },
    qualification: { type: String, default: 'B.Ed / M.Sc' },
    assignedClasses: [{ type: ObjectId, ref: 'Class' }],
    assignedSubjects: [{ type: ObjectId, ref: 'Subject' }],
    phone: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const ParentSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    parentId: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    relationship: { type: String, default: 'Mother / Guardian' },
    occupation: { type: String, default: '' },
    children: [{ type: ObjectId, ref: 'Student' }],
    avatarUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const ClassSchema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    level: { type: String, enum: ['junior', 'senior'], required: true },
    order: { type: Number, default: 1 },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

const ClassArmSchema = new Schema(
  {
    name: { type: String, required: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    classTeacherId: { type: ObjectId, ref: 'Teacher', default: null },
    capacity: { type: Number, default: 35 },
  },
  { timestamps: true }
);

const SubjectSchema = new Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    department: { type: String, default: 'General' },
    level: { type: String, enum: ['junior', 'senior', 'both'], default: 'both' },
    description: { type: String, default: '' },
    classes: [{ type: ObjectId, ref: 'Class' }],
  },
  { timestamps: true }
);

const AcademicSessionSchema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    isCurrent: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const TermSchema = new Schema(
  {
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    name: { type: String, enum: ['First Term', 'Second Term', 'Third Term'], required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    nextResumptionDate: { type: String, default: '' },
    isCurrent: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const EnrollmentSchema = new Schema(
  {
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', required: true },
    armId: { type: ObjectId, ref: 'ClassArm' },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true },
    termId: { type: ObjectId, ref: 'Term' },
    status: { type: String, enum: ['enrolled', 'promoted', 'completed', 'transferred'], default: 'enrolled' },
  },
  { timestamps: true }
);

const AttendanceSchema = new Schema(
  {
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    armId: { type: ObjectId, ref: 'ClassArm', index: true },
    subjectId: { type: ObjectId, ref: 'Subject', default: null },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    date: { type: String, required: true, index: true },
    status: { type: String, enum: ['present', 'absent', 'late', 'excused'], required: true },
    remark: { type: String, default: '' },
    recordedBy: { type: ObjectId, ref: 'User' },
    editHistory: { type: Array, default: [] },
  },
  { timestamps: true }
);

const ExaminationSchema = new Schema(
  {
    title: { type: String, required: true },
    type: { type: String, enum: ['examination', 'test', 'quiz'], default: 'examination' },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    subjectId: { type: ObjectId, ref: 'Subject', required: true, index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true },
    termId: { type: ObjectId, ref: 'Term', required: true },
    teacherId: { type: ObjectId, ref: 'Teacher' },
    instructions: { type: String, default: 'Answer all questions carefully before submitting.' },
    examDate: { type: String, required: true },
    startTime: { type: String, default: '08:00' },
    endTime: { type: String, default: '18:00' },
    durationMinutes: { type: Number, default: 45 },
    totalMarks: { type: Number, default: 40 },
    randomizeQuestions: { type: Boolean, default: true },
    randomizeOptions: { type: Boolean, default: true },
    status: { type: String, enum: ['draft', 'published', 'closed'], default: 'draft', index: true },
    resultsPublished: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const QuestionSchema = new Schema(
  {
    examinationId: { type: ObjectId, ref: 'Examination', required: true, index: true },
    type: { type: String, enum: ['mcq', 'true_false', 'fill_gap', 'short_answer', 'essay'], required: true },
    prompt: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    options: { type: [String], default: [] },
    correctAnswer: { type: String, default: '' },
    marks: { type: Number, default: 2 },
    order: { type: Number, default: 1 },
  },
  { timestamps: true }
);

const ExaminationAttemptSchema = new Schema(
  {
    examinationId: { type: ObjectId, ref: 'Examination', required: true, index: true },
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    questionOrder: { type: [String], default: [] },
    optionOrders: { type: Schema.Types.Mixed, default: {} },
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date, default: null },
    status: { type: String, enum: ['in_progress', 'submitted', 'graded'], default: 'in_progress', index: true },
    objectiveScore: { type: Number, default: 0 },
    subjectiveScore: { type: Number, default: 0 },
    totalScore: { type: Number, default: 0 },
    maxScore: { type: Number, default: 0 },
    flaggedQuestions: { type: [String], default: [] },
    activityLog: { type: Array, default: [] },
    gradedBy: { type: ObjectId, ref: 'User', default: null },
    teacherFeedback: { type: String, default: '' },
  },
  { timestamps: true }
);

const AnswerSchema = new Schema(
  {
    attemptId: { type: ObjectId, ref: 'ExaminationAttempt', required: true, index: true },
    questionId: { type: ObjectId, ref: 'Question', required: true, index: true },
    studentId: { type: ObjectId, ref: 'Student', required: true },
    responseText: { type: String, default: '' },
    selectedOption: { type: String, default: '' },
    isCorrect: { type: Boolean, default: null },
    marksAwarded: { type: Number, default: 0 },
    maxMarks: { type: Number, default: 0 },
    teacherComment: { type: String, default: '' },
    markedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const AssignmentSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    subjectId: { type: ObjectId, ref: 'Subject', required: true, index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession' },
    termId: { type: ObjectId, ref: 'Term' },
    teacherId: { type: ObjectId, ref: 'Teacher' },
    dueDate: { type: String, required: true },
    maxScore: { type: Number, default: 20 },
    attachmentUrl: { type: String, default: '' },
    attachmentName: { type: String, default: '' },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const AssignmentSubmissionSchema = new Schema(
  {
    assignmentId: { type: ObjectId, ref: 'Assignment', required: true, index: true },
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    content: { type: String, default: '' },
    fileUrl: { type: String, default: '' },
    fileName: { type: String, default: '' },
    submittedAt: { type: Date, default: Date.now },
    score: { type: Number, default: null },
    feedback: { type: String, default: '' },
    status: { type: String, enum: ['submitted', 'graded'], default: 'submitted' },
    gradedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const AssessmentSchema = new Schema(
  {
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    subjectId: { type: ObjectId, ref: 'Subject', required: true },
    classId: { type: ObjectId, ref: 'Class', required: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true },
    termId: { type: ObjectId, ref: 'Term', required: true },
    title: { type: String, required: true },
    score: { type: Number, default: 0 },
    maxScore: { type: Number, default: 100 },
    sourceExamId: { type: ObjectId, ref: 'Examination', default: null },
    recordedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

const ResultSchema = new Schema(
  {
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    subjectId: { type: ObjectId, ref: 'Subject', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    armId: { type: ObjectId, ref: 'ClassArm' },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    caScore: { type: Number, default: 0, min: 0, max: 20 },
    testScore: { type: Number, default: 0, min: 0, max: 20 },
    examScore: { type: Number, default: 0, min: 0, max: 60 },
    totalScore: { type: Number, default: 0, min: 0, max: 100 },
    grade: { type: String, default: 'F9' },
    remark: { type: String, default: '' },
    isPublished: { type: Boolean, default: false, index: true },
    locked: { type: Boolean, default: false },
    updatedBy: { type: ObjectId, ref: 'User' },
    auditTrail: { type: Array, default: [] },
  },
  { timestamps: true }
);

const ReportCardSchema = new Schema(
  {
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    armId: { type: ObjectId, ref: 'ClassArm' },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    averageScore: { type: Number, default: 0 },
    totalMarksObtained: { type: Number, default: 0 },
    totalMarksPossible: { type: Number, default: 0 },
    classPosition: { type: Number, default: null },
    classSize: { type: Number, default: 0 },
    attendanceSummary: {
      totalDays: { type: Number, default: 0 },
      present: { type: Number, default: 0 },
      absent: { type: Number, default: 0 },
      late: { type: Number, default: 0 },
      excused: { type: Number, default: 0 },
      percentage: { type: Number, default: 0 },
    },
    teacherComment: { type: String, default: '' },
    principalComment: { type: String, default: '' },
    promotionStatus: { type: String, default: 'Promoted to Next Term' },
    nextTermResumptionDate: { type: String, default: '' },
    isPublished: { type: Boolean, default: false, index: true },
    approvedBy: { type: ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },
    resultsSnapshot: { type: Array, default: [] },
  },
  { timestamps: true }
);

const TimetableSchema = new Schema(
  {
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    armId: { type: ObjectId, ref: 'ClassArm' },
    subjectId: { type: ObjectId, ref: 'Subject', required: true },
    teacherId: { type: ObjectId, ref: 'Teacher' },
    sessionId: { type: ObjectId, ref: 'AcademicSession' },
    termId: { type: ObjectId, ref: 'Term' },
    dayOfWeek: { type: String, enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    room: { type: String, default: 'Room 101' },
    type: { type: String, enum: ['lesson', 'exam'], default: 'lesson' },
  },
  { timestamps: true }
);

const AnnouncementSchema = new Schema(
  {
    title: { type: String, required: true },
    content: { type: String, required: true },
    category: { type: String, enum: ['academic', 'event', 'admissions', 'general', 'holiday'], default: 'general' },
    targetRole: { type: String, enum: ['all', 'student', 'teacher', 'parent', 'admin'], default: 'all' },
    targetClassId: { type: ObjectId, ref: 'Class', default: null },
    eventDate: { type: String, default: '' },
    location: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    authorId: { type: ObjectId, ref: 'User' },
    isPublic: { type: Boolean, default: false, index: true },
    isPinned: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, default: 'general' },
    link: { type: String, default: '' },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const LearningMaterialSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, default: '' },
    subjectId: { type: ObjectId, ref: 'Subject', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    teacherId: { type: ObjectId, ref: 'Teacher' },
    fileUrl: { type: String, default: '' },
    fileName: { type: String, default: '' },
    fileType: { type: String, default: 'pdf' },
    externalUrl: { type: String, default: '' },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const ActivityLogSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', index: true },
    userName: { type: String, default: '' },
    role: { type: String, default: '' },
    action: { type: String, required: true },
    resource: { type: String, required: true },
    resourceId: { type: String, default: '' },
    details: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

const SchoolConfigSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    schoolName: { type: String, default: 'Crestview Academy' },
    motto: { type: String, default: 'Knowledge, Character, Service' },
    email: { type: String, default: 'admissions@crestview.sch.ng' },
    phone: { type: String, default: '+234 803 123 4567' },
    address: { type: String, default: 'Plot 12, Crestview Road, Ikeja, Lagos State, Nigeria' },
    principalName: { type: String, default: 'Mrs. Folasade Adebayo' },
    principalTitle: { type: String, default: 'Principal' },
    principalMessage: { type: String, default: '' },
    showClassPosition: { type: Boolean, default: true },
    nextResumptionDate: { type: String, default: '2027-01-11' },
    gradingScale: {
      type: Array,
      default: [
        { grade: 'A1', minScore: 75, maxScore: 100, remark: 'Excellent' },
        { grade: 'B2', minScore: 70, maxScore: 74, remark: 'Very Good' },
        { grade: 'B3', minScore: 65, maxScore: 69, remark: 'Good' },
        { grade: 'C4', minScore: 60, maxScore: 64, remark: 'Credit' },
        { grade: 'C5', minScore: 55, maxScore: 59, remark: 'Credit' },
        { grade: 'C6', minScore: 50, maxScore: 54, remark: 'Credit' },
        { grade: 'D7', minScore: 45, maxScore: 49, remark: 'Pass' },
        { grade: 'E8', minScore: 40, maxScore: 44, remark: 'Pass' },
        { grade: 'F9', minScore: 0, maxScore: 39, remark: 'Fail' },
      ],
    },
    academicCalendar: { type: Array, default: [] },
    demoSeeded: { type: Boolean, default: false },
    adminClaimed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const AdmissionApplicationSchema = new Schema(
  {
    applicationNumber: { type: String, required: true, unique: true, index: true },
    applicantName: { type: String, required: true },
    dateOfBirth: { type: String, required: true },
    gender: { type: String, default: 'Female' },
    applyingClass: { type: String, required: true },
    guardianName: { type: String, required: true },
    guardianEmail: { type: String, required: true },
    guardianPhone: { type: String, required: true },
    previousSchool: { type: String, default: '' },
    stateOfOrigin: { type: String, default: '' },
    statement: { type: String, default: '' },
    documentUrl: { type: String, default: '' },
    documentName: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'under_review', 'accepted', 'waitlisted'], default: 'pending' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

const ContactInquirySchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: '' },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ['new', 'responded'], default: 'new' },
  },
  { timestamps: true }
);

// School & Financial Management Models
const FeeStructureSchema = new Schema(
  {
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    studentType: {
      type: String,
      enum: ['preexisting', 'newly_enrolled'],
      default: 'preexisting',
      index: true,
    },
    title: { type: String, required: true, trim: true },
    items: {
      type: Array,
      default: [], // [{ id, name, description, amount, category }]
    },
    subtotal: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['draft', 'active', 'archived'], default: 'draft', index: true },
    version: { type: Number, default: 1 },
    dueDate: { type: String, default: '' },
    notes: { type: String, default: '' },
    activatedAt: { type: Date, default: null },
    activatedBy: { type: ObjectId, ref: 'User', default: null },
    createdBy: { type: ObjectId, ref: 'User', default: null },
    updatedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const TransportationConfigSchema = new Schema(
  {
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    oneWayAmount: { type: Number, default: 0, min: 0 },
    twoWayAmount: { type: Number, default: 0, min: 0 },
    description: { type: String, default: 'School bus transportation service' },
    isActive: { type: Boolean, default: true },
    updatedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const StudentFeeAdjustmentSchema = new Schema(
  {
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    type: { type: String, enum: ['discount', 'exemption', 'additional_charge'], required: true },
    label: { type: String, required: true, trim: true },
    appliesTo: { type: String, enum: ['total', 'tuition', 'transportation'], default: 'total' },
    amountType: { type: String, enum: ['fixed', 'percentage'], default: 'fixed' },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, default: '' },
    status: { type: String, enum: ['approved', 'revoked'], default: 'approved', index: true },
    approvedBy: { type: ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: Date.now },
    revokedBy: { type: ObjectId, ref: 'User', default: null },
    revokedReason: { type: String, default: '' },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const InvoiceSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, index: true },
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', required: true, index: true },
    armId: { type: ObjectId, ref: 'ClassArm', default: null },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    feeStructureId: { type: ObjectId, ref: 'FeeStructure', default: null },
    studentType: {
      type: String,
      enum: ['preexisting', 'newly_enrolled'],
      default: 'preexisting',
    },
    lineItems: { type: Array, default: [] }, // [{ description, category, amount }]
    feeSubtotal: { type: Number, default: 0, min: 0 },
    transportationOption: { type: String, enum: ['none', 'one_way', 'two_way'], default: 'none' },
    transportationAmount: { type: Number, default: 0, min: 0 },
    adjustments: { type: Array, default: [] }, // [{ adjustmentId, label, type, amount }]
    discountTotal: { type: Number, default: 0, min: 0 },
    additionalChargeTotal: { type: Number, default: 0, min: 0 },
    totalExpected: { type: Number, default: 0, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    balance: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['draft', 'issued', 'partial', 'paid', 'void'], default: 'draft', index: true },
    dueDate: { type: String, default: '' },
    notes: { type: String, default: '' },
    issuedAt: { type: Date, default: null },
    issuedBy: { type: ObjectId, ref: 'User', default: null },
    snapshotStudentName: { type: String, default: '' },
    snapshotStudentId: { type: String, default: '' },
    snapshotClassName: { type: String, default: '' },
    snapshotArmName: { type: String, default: '' },
    snapshotSessionName: { type: String, default: '' },
    snapshotTermName: { type: String, default: '' },
  },
  { timestamps: true }
);

const PaymentSchema = new Schema(
  {
    paymentReference: { type: String, required: true, unique: true, index: true },
    transactionReference: { type: String, default: '', trim: true, index: true },
    idempotencyKey: { type: String, default: '', index: true },
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    invoiceId: { type: ObjectId, ref: 'Invoice', default: null, index: true },
    purpose: { type: String, default: '', trim: true },
    purposeCategory: {
      type: String,
      enum: ['school_fees', 'transportation', 'books', 'custom'],
      default: 'school_fees',
    },
    entryType: { type: String, enum: ['payment', 'reversal'], default: 'payment', index: true },
    reversesPaymentId: { type: ObjectId, ref: 'Payment', default: null },
    isReversed: { type: Boolean, default: false },
    reversalReason: { type: String, default: '' },
    reversedBy: { type: ObjectId, ref: 'User', default: null },
    reversedByName: { type: String, default: '' },
    reversedAt: { type: Date, default: null },
    amount: { type: Number, required: true }, // positive for payment, negative for reversal
    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'pos', 'cheque', 'other'],
      default: 'bank_transfer',
    },
    paymentDate: { type: String, required: true, index: true },
    description: { type: String, default: '' },
    expectedAmountSnapshot: { type: Number, default: 0 },
    previousPaidTotal: { type: Number, default: 0 },
    totalPaidAfter: { type: Number, default: 0 },
    balanceAfter: { type: Number, default: 0 },
    recordedBy: { type: ObjectId, ref: 'User', default: null },
    recordedByName: { type: String, default: '' },
    snapshotStudentName: { type: String, default: '' },
    snapshotStudentId: { type: String, default: '' },
    snapshotClassName: { type: String, default: '' },
    snapshotSessionName: { type: String, default: '' },
    snapshotTermName: { type: String, default: '' },
  },
  { timestamps: true }
);

const ReceiptSchema = new Schema(
  {
    receiptNumber: { type: String, required: true, unique: true, index: true },
    paymentId: { type: ObjectId, ref: 'Payment', required: true, unique: true, index: true },
    invoiceId: { type: ObjectId, ref: 'Invoice', default: null, index: true },
    studentId: { type: ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: ObjectId, ref: 'Class', index: true },
    sessionId: { type: ObjectId, ref: 'AcademicSession', required: true, index: true },
    termId: { type: ObjectId, ref: 'Term', required: true, index: true },
    snapshotSchool: { type: Schema.Types.Mixed, default: {} },
    snapshotStudent: { type: Schema.Types.Mixed, default: {} },
    invoiceNumber: { type: String, default: '' },
    sessionName: { type: String, default: '' },
    termName: { type: String, default: '' },
    purpose: { type: String, default: '' },
    paymentMethod: { type: String, default: '' },
    paymentDate: { type: String, default: '' },
    transactionReference: { type: String, default: '' },
    description: { type: String, default: '' },
    amountExpected: { type: Number, default: 0 },
    previousPayments: { type: Number, default: 0 },
    currentPayment: { type: Number, default: 0 },
    totalAmountPaid: { type: Number, default: 0 },
    outstandingBalance: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['paid', 'partial', 'recorded', 'reversed'], default: 'recorded' },
    issuedBy: { type: ObjectId, ref: 'User', default: null },
    issuedByName: { type: String, default: '' },
    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const User = getModel('User', UserSchema);
export const Student = getModel('Student', StudentSchema);
export const Teacher = getModel('Teacher', TeacherSchema);
export const Parent = getModel('Parent', ParentSchema);
export const ClassModel = getModel('Class', ClassSchema);
export const ClassArm = getModel('ClassArm', ClassArmSchema);
export const Subject = getModel('Subject', SubjectSchema);
export const AcademicSession = getModel('AcademicSession', AcademicSessionSchema);
export const Term = getModel('Term', TermSchema);
export const Enrollment = getModel('Enrollment', EnrollmentSchema);
export const Attendance = getModel('Attendance', AttendanceSchema);
export const Examination = getModel('Examination', ExaminationSchema);
export const Question = getModel('Question', QuestionSchema);
export const ExaminationAttempt = getModel('ExaminationAttempt', ExaminationAttemptSchema);
export const Answer = getModel('Answer', AnswerSchema);
export const Assignment = getModel('Assignment', AssignmentSchema);
export const AssignmentSubmission = getModel('AssignmentSubmission', AssignmentSubmissionSchema);
export const Assessment = getModel('Assessment', AssessmentSchema);
export const Result = getModel('Result', ResultSchema);
export const ReportCard = getModel('ReportCard', ReportCardSchema);
export const Timetable = getModel('Timetable', TimetableSchema);
export const Announcement = getModel('Announcement', AnnouncementSchema);
export const Notification = getModel('Notification', NotificationSchema);
export const LearningMaterial = getModel('LearningMaterial', LearningMaterialSchema);
export const ActivityLog = getModel('ActivityLog', ActivityLogSchema);
export const SchoolConfig = getModel('SchoolConfig', SchoolConfigSchema);
export const AdmissionApplication = getModel('AdmissionApplication', AdmissionApplicationSchema);
export const ContactInquiry = getModel('ContactInquiry', ContactInquirySchema);
export const FeeStructure = getModel('FeeStructure', FeeStructureSchema);
export const TransportationConfig = getModel('TransportationConfig', TransportationConfigSchema);
export const StudentFeeAdjustment = getModel('StudentFeeAdjustment', StudentFeeAdjustmentSchema);
export const Invoice = getModel('Invoice', InvoiceSchema);
export const Payment = getModel('Payment', PaymentSchema);
export const Receipt = getModel('Receipt', ReceiptSchema);
