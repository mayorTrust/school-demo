import { Attendance, ReportCard, Result, SchoolConfig, Student, Subject } from '../models/index.js';

// Standard WAEC / NECO (WASSCE & SSCE) grading scale, A1 to F9.
export const DEFAULT_GRADING_SCALE = [
  { grade: 'A1', minScore: 75, maxScore: 100, remark: 'Excellent' },
  { grade: 'B2', minScore: 70, maxScore: 74, remark: 'Very Good' },
  { grade: 'B3', minScore: 65, maxScore: 69, remark: 'Good' },
  { grade: 'C4', minScore: 60, maxScore: 64, remark: 'Credit' },
  { grade: 'C5', minScore: 55, maxScore: 59, remark: 'Credit' },
  { grade: 'C6', minScore: 50, maxScore: 54, remark: 'Credit' },
  { grade: 'D7', minScore: 45, maxScore: 49, remark: 'Pass' },
  { grade: 'E8', minScore: 40, maxScore: 44, remark: 'Pass' },
  { grade: 'F9', minScore: 0, maxScore: 39, remark: 'Fail' },
];

export async function getSchoolConfigDoc() {
  let config = await SchoolConfig.findOne({ key: 'default' }).lean();
  if (!config) {
    const created = await SchoolConfig.create({
      key: 'default',
      gradingScale: DEFAULT_GRADING_SCALE,
    });
    config = created.toObject ? created.toObject() : created;
  }
  return config;
}

export function computeGrade(totalScore, gradingScale = DEFAULT_GRADING_SCALE) {
  const score = Math.round(Number(totalScore) || 0);
  const scale = Array.isArray(gradingScale) && gradingScale.length > 0 ? gradingScale : DEFAULT_GRADING_SCALE;
  const sorted = [...scale].sort((a, b) => Number(b.minScore) - Number(a.minScore));
  for (const band of sorted) {
    if (score >= Number(band.minScore) && score <= Number(band.maxScore)) {
      return { grade: band.grade, remark: band.remark };
    }
  }
  if (score >= 100 && sorted[0]) {
    return { grade: sorted[0].grade, remark: sorted[0].remark };
  }
  return { grade: 'F9', remark: 'Fail' };
}

export async function calculateAttendanceSummary(studentId, sessionId, termId) {
  const query = { studentId };
  if (sessionId) query.sessionId = sessionId;
  if (termId) query.termId = termId;
  const records = await Attendance.find(query).lean();
  const totalDays = records.length;
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const r of records) {
    if (r.status === 'present') present++;
    else if (r.status === 'absent') absent++;
    else if (r.status === 'late') late++;
    else if (r.status === 'excused') excused++;
  }

  const effectivePresent = present + late + excused;
  const percentage = totalDays > 0 ? Math.round((effectivePresent / totalDays) * 1000) / 10 : 100;

  return {
    totalDays,
    present,
    absent,
    late,
    excused,
    percentage,
  };
}

export async function generateClassReportCards({
  classId,
  sessionId,
  termId,
  approvedBy = null,
  publish = false,
  teacherCommentsByStudent = {},
  principalCommentsByStudent = {},
}) {
  const config = await getSchoolConfigDoc();
  const students = await Student.find({ classId, status: 'active' }).lean();
  const subjects = await Subject.find({ classes: classId }).lean();
  const subjectMap = new Map(subjects.map((s) => [String(s._id), s]));

  const summaries = [];
  for (const student of students) {
    const results = await Result.find({
      studentId: student._id,
      classId,
      sessionId,
      termId,
    }).lean();

    const snapshot = results.map((r) => {
      const subj = subjectMap.get(String(r.subjectId));
      return {
        subjectId: String(r.subjectId),
        subjectName: subj?.name || 'Subject',
        subjectCode: subj?.code || '',
        caScore: Number(r.caScore || 0),
        testScore: Number(r.testScore || 0),
        examScore: Number(r.examScore || 0),
        totalScore: Number(r.totalScore || 0),
        grade: r.grade || 'F9',
        remark: r.remark || '',
      };
    });

    const totalMarksObtained = snapshot.reduce((sum, item) => sum + item.totalScore, 0);
    const totalMarksPossible = snapshot.length * 100;
    const averageScore = snapshot.length > 0 ? Math.round((totalMarksObtained / snapshot.length) * 10) / 10 : 0;

    summaries.push({
      student,
      snapshot,
      totalMarksObtained,
      totalMarksPossible,
      averageScore,
    });
  }

  summaries.sort((a, b) => b.averageScore - a.averageScore);

  // Students with the same average share a position (e.g. two students tie for 2nd).
  let lastScore = null;
  let lastPosition = 0;
  summaries.forEach((entry, idx) => {
    if (lastScore !== null && entry.averageScore === lastScore) {
      entry.position = lastPosition;
    } else {
      entry.position = idx + 1;
      lastPosition = entry.position;
      lastScore = entry.averageScore;
    }
  });

  const generated = [];
  for (let i = 0; i < summaries.length; i++) {
    const item = summaries[i];
    const sid = String(item.student._id);
    const attendanceSummary = await calculateAttendanceSummary(item.student._id, sessionId, termId);
    const existing = await ReportCard.findOne({
      studentId: item.student._id,
      classId,
      sessionId,
      termId,
    }).lean();

    const defaultTeacherComment =
      item.averageScore >= 75
        ? 'An excellent, hardworking and well-behaved student. Keep it up.'
        : item.averageScore >= 60
        ? 'A good result. Steady progress in most subjects; more effort will bring even better results.'
        : 'Can do better. Needs to study more consistently and seek help in the weaker subjects.';

    const defaultPrincipalComment =
      item.averageScore >= 75
        ? 'An outstanding result. Keep the school\'s flag flying high.'
        : item.averageScore >= 50
        ? 'A fair performance. Aim higher next term.'
        : 'Parents/guardians are advised to supervise home study and arrange extra lessons in the weaker subjects.';

    const promotionStatus =
      item.averageScore >= 45 ? 'Promoted / Good Standing' : item.averageScore >= 40 ? 'Promoted on Trial' : 'Advised to Repeat Class';

    const payload = {
      studentId: item.student._id,
      classId,
      armId: item.student.armId || null,
      sessionId,
      termId,
      averageScore: item.averageScore,
      totalMarksObtained: item.totalMarksObtained,
      totalMarksPossible: item.totalMarksPossible,
      classPosition: config.showClassPosition ? item.position : null,
      classSize: summaries.length,
      attendanceSummary,
      teacherComment: teacherCommentsByStudent[sid] ?? existing?.teacherComment ?? defaultTeacherComment,
      principalComment: principalCommentsByStudent[sid] ?? existing?.principalComment ?? defaultPrincipalComment,
      promotionStatus,
      nextTermResumptionDate: config.nextResumptionDate || '2027-01-11',
      isPublished: publish ? true : existing?.isPublished || false,
      approvedBy: publish ? approvedBy : existing?.approvedBy || null,
      publishedAt: publish ? new Date().toISOString() : existing?.publishedAt || null,
      resultsSnapshot: item.snapshot,
    };

    const saved = await ReportCard.findOneAndUpdate(
      { studentId: item.student._id, classId, sessionId, termId },
      { $set: payload },
      { upsert: true, new: true }
    );
    if (publish) {
      await Result.updateMany(
        { studentId: item.student._id, classId, sessionId, termId },
        { $set: { isPublished: true, locked: true } }
      );
    }
    generated.push(saved);
  }

  return generated;
}
