import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, ClipboardEdit, Eye, FileSpreadsheet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PortalLayout from '../../components/PortalLayout.jsx';
import ReportCardDocument from '../../components/ReportCardDocument.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function TeacherResults() {
  const { user, profile } = useAuth();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [terms, setTerms] = useState([]);

  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [termId, setTermId] = useState('');

  // 'entry' = Enter Scores by Subject | 'classified' = Student-by-Student Classified Results
  const [viewMode, setViewMode] = useState('entry');
  const [students, setStudents] = useState([]);
  const [scores, setScores] = useState({});
  const [studentSummaries, setStudentSummaries] = useState([]);
  const [classSubjectsCount, setClassSubjectsCount] = useState(0);

  // Individual Student Classified Breakdown state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentResults, setStudentResults] = useState([]);
  const [studentPeriodFilter, setStudentPeriodFilter] = useState('all');
  const [studentReportCards, setStudentReportCards] = useState([]);
  const [schoolConfig, setSchoolConfig] = useState(null);
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [loadingStudentDetail, setLoadingStudentDetail] = useState(false);

  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api.get('/classes'), api.get('/subjects')]).then(([cRes, sRes]) => {
      const allClasses = cRes.data.classes || [];
      const allSessions = cRes.data.sessions || [];
      const allTerms = cRes.data.terms || [];
      const allSubjects = sRes.data || [];

      const curSess = allSessions.find((s) => s.isCurrent) || allSessions[0];
      const curTerm = allTerms.find((t) => t.isCurrent) || allTerms[0];
      setSessions(allSessions);
      setTerms(allTerms);
      if (curSess) setSessionId(String(curSess._id));
      if (curTerm) setTermId(String(curTerm._id));

      if (user?.role === 'teacher' && profile) {
        const cls = profile.assignedClasses || [];
        const subs = profile.assignedSubjects || [];
        setClasses(cls);
        setSubjects(subs);
        if (cls[0]) setClassId(String(cls[0]._id || cls[0]));
        if (subs[0]) setSubjectId(String(subs[0]._id || subs[0]));
      } else {
        setClasses(allClasses);
        setSubjects(allSubjects);
        if (allClasses[0]) setClassId(String(allClasses[0]._id));
        if (allSubjects[0]) setSubjectId(String(allSubjects[0]._id));
      }
    });
  }, [user, profile]);

  const loadScoreSheet = useCallback(async () => {
    if (!classId || !subjectId) return;
    const params = new URLSearchParams({ classId, subjectId });
    if (sessionId) params.set('sessionId', sessionId);
    if (termId) params.set('termId', termId);

    const [stuRes, resRes] = await Promise.all([
      api.get(`/students?classId=${classId}&status=active`),
      api.get(`/results?${params.toString()}`),
    ]);
    const stuList = stuRes.data || [];
    const resList = resRes.data || [];
    const resMap = new Map(resList.map((r) => [String(r.studentId?._id || r.studentId), r]));
    let anyLocked = false;

    const nextScores = {};
    for (const s of stuList) {
      const existing = resMap.get(String(s._id));
      if (existing?.locked) anyLocked = true;
      nextScores[String(s._id)] = {
        caScore: existing?.caScore ?? 0,
        testScore: existing?.testScore ?? 0,
        examScore: existing?.examScore ?? 0,
        grade: existing?.grade ?? '—',
        remark: existing?.remark ?? '—',
      };
    }
    setStudents(stuList);
    setScores(nextScores);
    setLocked(anyLocked && user?.role !== 'admin');
  }, [classId, subjectId, sessionId, termId, user]);

  const loadClassSummaries = useCallback(async () => {
    if (!classId) return;
    const params = new URLSearchParams({ classId });
    if (sessionId) params.set('sessionId', sessionId);
    if (termId) params.set('termId', termId);

    try {
      const { data } = await api.get(`/results/student-summaries?${params.toString()}`);
      setStudentSummaries(data.summaries || []);
      setClassSubjectsCount(data.classSubjectsCount || 0);
    } catch {
      setStudentSummaries([]);
    }
  }, [classId, sessionId, termId]);

  useEffect(() => {
    loadScoreSheet();
  }, [loadScoreSheet]);

  useEffect(() => {
    loadClassSummaries();
  }, [loadClassSummaries]);

  const openStudentBreakdown = useCallback(
    async (studentObj) => {
      if (!studentObj?._id) return;
      setSelectedStudent(studentObj);
      setViewMode('classified');
      setShowReportPreview(false);
      setLoadingStudentDetail(true);
      setErr('');
      try {
        const [resRes, rcRes] = await Promise.all([
          api.get(`/results?studentId=${studentObj._id}`),
          api.get(`/report-cards?studentId=${studentObj._id}`),
        ]);
        const list = resRes.data || [];
        setStudentResults(list);
        setStudentReportCards(rcRes.data?.reportCards || []);
        setSchoolConfig(rcRes.data?.schoolConfig || null);

        if (sessionId && termId) {
          const matchingKey = `${sessionId}_${termId}`;
          const hasMatching = list.some((r) => `${r.sessionId?._id || ''}_${r.termId?._id || ''}` === matchingKey);
          setStudentPeriodFilter(hasMatching ? matchingKey : 'all');
        } else {
          setStudentPeriodFilter('all');
        }
      } catch (e) {
        setErr(e.response?.data?.error || 'Unable to load student subject breakdown');
      } finally {
        setLoadingStudentDetail(false);
      }
    },
    [sessionId, termId]
  );

  const summaryMap = useMemo(
    () => new Map(studentSummaries.map((item) => [String(item.student?._id), item])),
    [studentSummaries]
  );

  const assignedSubjectIds = useMemo(
    () => new Set(subjects.map((s) => String(s._id || s))),
    [subjects]
  );

  const studentPeriods = useMemo(
    () =>
      Array.from(
        new Map(
          studentResults.map((r) => {
            const key = `${r.sessionId?._id || ''}_${r.termId?._id || ''}`;
            const label = `${r.sessionId?.name || 'Session'} · ${r.termId?.name || 'Term'}`;
            return [key, label];
          })
        ).entries()
      ),
    [studentResults]
  );

  const filteredStudentResults = useMemo(() => {
    const rows = studentResults.filter((r) => {
      if (studentPeriodFilter === 'all') return true;
      const key = `${r.sessionId?._id || ''}_${r.termId?._id || ''}`;
      return key === studentPeriodFilter;
    });
    return [...rows].sort((a, b) => (a.subjectId?.name || '').localeCompare(b.subjectId?.name || ''));
  }, [studentResults, studentPeriodFilter]);

  const studentMetrics = useMemo(() => {
    const count = filteredStudentResults.length;
    const totalObtained = filteredStudentResults.reduce((s, r) => s + Number(r.totalScore || 0), 0);
    const totalPossible = count * 100;
    const average = count > 0 ? Math.round((totalObtained / count) * 10) / 10 : 0;
    return { count, totalObtained, totalPossible, average };
  }, [filteredStudentResults]);

  const studentChartData = useMemo(
    () =>
      filteredStudentResults.map((r) => ({
        subject: r.subjectId?.code || r.subjectId?.name?.slice(0, 6) || 'SUB',
        total: r.totalScore,
      })),
    [filteredStudentResults]
  );

  const matchingReportCard = useMemo(() => {
    if (studentReportCards.length === 0) return null;
    if (studentPeriodFilter === 'all') return studentReportCards[0];
    return (
      studentReportCards.find(
        (rc) => `${rc.sessionId?._id || ''}_${rc.termId?._id || ''}` === studentPeriodFilter
      ) || studentReportCards[0]
    );
  }, [studentReportCards, studentPeriodFilter]);

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const entries = students.map((s) => ({
        studentId: s._id,
        caScore: Number(scores[String(s._id)]?.caScore || 0),
        testScore: Number(scores[String(s._id)]?.testScore || 0),
        examScore: Number(scores[String(s._id)]?.examScore || 0),
      }));
      await api.post('/results/bulk', {
        classId,
        subjectId,
        sessionId: sessionId || undefined,
        termId: termId || undefined,
        entries,
      });
      setMsg('Subject scores saved and graded automatically.');
      await Promise.all([loadScoreSheet(), loadClassSummaries()]);
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to save results');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateDrafts = async () => {
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await api.post('/report-cards/generate', {
        classId,
        sessionId: sessionId || undefined,
        termId: termId || undefined,
        publish: false,
      });
      setMsg('Class draft report cards compiled from recorded subject scores.');
      await loadClassSummaries();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to generate report cards');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalLayout title="Scores & Classified Results" breadcrumb="Teacher Portal / Results">
      <div className="space-y-6">
        {/* Top Controls */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSelectedStudent(null);
                  }}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {classes.map((c) => (
                    <option key={c._id || c} value={c._id || c}>
                      {c.name || c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Session</label>
                <select
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {sessions.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Term</label>
                <select
                  value={termId}
                  onChange={(e) => setTermId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {terms.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.sessionId?.name ? `${t.sessionId.name} · ` : ''}
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {viewMode === 'entry' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Subject to Grade</label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s._id || s} value={s._id || s}>
                        {s.name || s}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleGenerateDrafts}
                disabled={saving || !classId}
                className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white hover:bg-slate-50"
              >
                Compile Draft Report Cards
              </button>
              {viewMode === 'entry' && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || locked || students.length === 0}
                  className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Subject Scores'}
                </button>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-1 p-1 bg-[#F3F8F4] border border-slate-200 rounded-md">
              <button
                type="button"
                onClick={() => setViewMode('entry')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors ${
                  viewMode === 'entry' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardEdit className="w-3.5 h-3.5" />
                Enter Scores by Subject
              </button>
              <button
                type="button"
                onClick={() => setViewMode('classified')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors ${
                  viewMode === 'classified' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Student Results Breakdown
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Click any student&apos;s name to inspect all classified subjects and overall standing.
            </p>
          </div>
        </div>

        {locked && viewMode === 'entry' && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-sm text-amber-900">
            These subject scores are published and locked. Contact an administrator for post-publication audited corrections.
          </div>
        )}
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {/* MODE 1: Subject Score Entry Table */}
        {viewMode === 'entry' && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Student (Click for All Subjects)</th>
                    <th className="py-3 px-4 font-semibold text-right">CA (0–20)</th>
                    <th className="py-3 px-4 font-semibold text-right">Test (0–20)</th>
                    <th className="py-3 px-4 font-semibold text-right">Exam (0–60)</th>
                    <th className="py-3 px-4 font-semibold text-right">Subject Total</th>
                    <th className="py-3 px-4 font-semibold text-center">Grade</th>
                    <th className="py-3 px-4 font-semibold text-right">Overall Avg</th>
                    <th className="py-3 px-6 font-semibold text-right">Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-sm text-slate-500">
                        No active students found in this class.
                      </td>
                    </tr>
                  ) : (
                    students.map((s) => {
                      const sid = String(s._id);
                      const row = scores[sid] || { caScore: 0, testScore: 0, examScore: 0, grade: '—' };
                      const total = Number(row.caScore || 0) + Number(row.testScore || 0) + Number(row.examScore || 0);
                      const overall = summaryMap.get(sid);
                      return (
                        <tr key={sid} className="hover:bg-slate-50/80">
                          <td className="py-3 px-6">
                            <button
                              type="button"
                              onClick={() => openStudentBreakdown(s)}
                              className="text-left group"
                            >
                              <span className="font-semibold text-slate-900 group-hover:text-[#0A5C36] group-hover:underline">
                                {s.fullName}
                              </span>
                              <span className="block font-mono text-xs text-slate-500">{s.studentId}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              max={20}
                              disabled={locked}
                              value={row.caScore}
                              onChange={(e) =>
                                setScores((p) => ({ ...p, [sid]: { ...row, caScore: e.target.value } }))
                              }
                              className="w-20 px-2 py-1.5 text-right font-mono border border-slate-300 rounded tabular-nums"
                            />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              max={20}
                              disabled={locked}
                              value={row.testScore}
                              onChange={(e) =>
                                setScores((p) => ({ ...p, [sid]: { ...row, testScore: e.target.value } }))
                              }
                              className="w-20 px-2 py-1.5 text-right font-mono border border-slate-300 rounded tabular-nums"
                            />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              max={60}
                              disabled={locked}
                              value={row.examScore}
                              onChange={(e) =>
                                setScores((p) => ({ ...p, [sid]: { ...row, examScore: e.target.value } }))
                              }
                              className="w-20 px-2 py-1.5 text-right font-mono border border-slate-300 rounded tabular-nums"
                            />
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                            {total}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-bold">{row.grade}</td>
                          <td className="py-3 px-4 text-right">
                            {overall && overall.subjectsGraded > 0 ? (
                              <div>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {overall.averageScore}%
                                </span>
                                <span className="block text-[11px] text-slate-500 font-mono tabular-nums">
                                  {overall.subjectsGraded} subj
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-6 text-right">
                            <button
                              type="button"
                              onClick={() => openStudentBreakdown(s)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md text-slate-700 hover:bg-[#F3F8F4] hover:border-[#0A5C36] hover:text-[#0A5C36] whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              All Subjects
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODE 2A: Class Roster Overview (when no individual student is selected yet) */}
        {viewMode === 'classified' && !selectedStudent && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
                  Class Academic Standing &amp; Classified Results
                </h2>
                <p className="text-xs text-slate-500">
                  Select a student below to inspect their subject-by-subject breakdown (CA, Test, Exam, Grade, and Overall Score).
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {studentSummaries.length} student(s) · {classSubjectsCount} curriculum subject(s)
              </span>
            </div>

            {studentSummaries.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No student result summaries found for this class and term yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-6 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold">Arm</th>
                      <th className="py-3 px-4 font-semibold text-right">Subjects Graded</th>
                      <th className="py-3 px-4 font-semibold text-right">Total Marks</th>
                      <th className="py-3 px-4 font-semibold text-right">Overall Average</th>
                      <th className="py-3 px-4 font-semibold text-center">Class Pos.</th>
                      <th className="py-3 px-4 font-semibold">Report Card</th>
                      <th className="py-3 px-6 font-semibold text-right">Classified Sheet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentSummaries.map((item) => {
                      const stu = item.student;
                      return (
                        <tr
                          key={stu._id}
                          onClick={() => openStudentBreakdown(stu)}
                          className="hover:bg-[#F3F8F4]/60 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-6">
                            <span className="font-semibold text-slate-900">{stu.fullName}</span>
                            <span className="block font-mono text-xs text-slate-500">{stu.studentId}</span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{stu.armId?.name || '—'}</td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            {item.subjectsGraded} / {item.expectedSubjects || item.subjectsGraded}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            {item.totalObtained} / {item.totalPossible}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                            {item.averageScore}%
                          </td>
                          <td className="py-3.5 px-4 text-center font-mono tabular-nums">
                            {item.classPosition ? `#${item.classPosition}` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold">
                            {item.reportCardStatus === 'published' ? (
                              <span className="text-emerald-700">Published</span>
                            ) : item.reportCardStatus === 'draft' ? (
                              <span className="text-amber-700">Draft Compiled</span>
                            ) : (
                              <span className="text-slate-400">Pending</span>
                            )}
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B7A4B] hover:underline">
                              View Classified Results &rarr;
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* MODE 2B: Individual Student Classified Multi-Subject Breakdown (mirrors StudentResults.jsx) */}
        {viewMode === 'classified' && selectedStudent && (
          <div className="space-y-6">
            {/* Student Header & Navigation */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B7A4B] hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Class Roster
                </button>
                <div className="flex flex-wrap items-baseline gap-2.5 pt-1">
                  <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">{selectedStudent.fullName}</h2>
                  <span className="font-mono text-xs text-slate-500">
                    {selectedStudent.studentId} · {selectedStudent.classId?.name || ''}{' '}
                    {selectedStudent.armId?.name || ''}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Switch Student</label>
                  <select
                    value={String(selectedStudent._id)}
                    onChange={(e) => {
                      const next = students.find((s) => String(s._id) === e.target.value) ||
                        studentSummaries.find((sum) => String(sum.student?._id) === e.target.value)?.student;
                      if (next) openStudentBreakdown(next);
                    }}
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {(students.length > 0 ? students : studentSummaries.map((i) => i.student)).map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.fullName} ({s.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Session / Term</label>
                  <select
                    value={studentPeriodFilter}
                    onChange={(e) => setStudentPeriodFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="all">All Recorded Terms</option>
                    {studentPeriods.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {matchingReportCard && (
                  <button
                    type="button"
                    onClick={() => setShowReportPreview((v) => !v)}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#0A5C36]" />
                    {showReportPreview ? 'Hide Report Card' : 'Preview Report Card'}
                  </button>
                )}
              </div>
            </div>

            {/* KPI Summary Row */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Overall Average Score</p>
                <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-1 tabular-nums">
                  {studentMetrics.average}%
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Total Marks Obtained</p>
                <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {studentMetrics.totalObtained} / {studentMetrics.totalPossible}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Subjects Classified</p>
                <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {studentMetrics.count}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Term Standing</p>
                <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-1 tabular-nums">
                  {matchingReportCard?.classPosition
                    ? `#${matchingReportCard.classPosition} / ${matchingReportCard.classSize || '—'}`
                    : matchingReportCard
                    ? 'Draft'
                    : 'In Progress'}
                </p>
              </div>
            </section>

            {/* Subject Score Comparison Chart */}
            {studentChartData.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-6">
                <h3 className="font-serif text-lg font-bold text-slate-900 mb-4">
                  Subject Score Comparison ({selectedStudent.fullName})
                </h3>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studentChartData} margin={{ top: 5, right: 10, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="total" fill="#0A5C36" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Full Classified Subject Breakdown Table */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900">
                    Subject-by-Subject Result Classification
                  </h3>
                  <p className="text-xs text-slate-500">
                    Complete breakdown of Continuous Assessment, Test, Examination, Grade, and Overall Score across all subjects.
                  </p>
                </div>
              </div>
              {loadingStudentDetail ? (
                <p className="p-6 text-sm text-slate-500">Loading classified subject scores...</p>
              ) : filteredStudentResults.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No subject scores recorded for this student in the selected term yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-3 px-6 font-semibold">Subject</th>
                        <th className="py-3 px-4 font-semibold">Session / Term</th>
                        <th className="py-3 px-4 font-semibold text-right">CA (20)</th>
                        <th className="py-3 px-4 font-semibold text-right">Test (20)</th>
                        <th className="py-3 px-4 font-semibold text-right">Exam (60)</th>
                        <th className="py-3 px-4 font-semibold text-right">Total (100)</th>
                        <th className="py-3 px-4 font-semibold text-center">Grade</th>
                        <th className="py-3 px-4 font-semibold">Remark</th>
                        <th className="py-3 px-6 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredStudentResults.map((r) => {
                        const subId = String(r.subjectId?._id || r.subjectId);
                        const canEditSub =
                          (user?.role === 'admin' || assignedSubjectIds.has(subId)) &&
                          (!r.locked || user?.role === 'admin');
                        return (
                          <tr key={r._id} className="hover:bg-slate-50">
                            <td className="py-3 px-6">
                              <span className="font-semibold text-slate-900">{r.subjectId?.name || 'Subject'}</span>
                              <span className="block font-mono text-[11px] text-slate-500">
                                {r.subjectId?.code || ''}
                                {r.subjectId?.department ? ` · ${r.subjectId.department}` : ''}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500">
                              {r.sessionId?.name} · {r.termId?.name}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{r.caScore}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{r.testScore}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{r.examScore}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                              {r.totalScore}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold">{r.grade}</td>
                            <td className="py-3 px-4 text-slate-600">{r.remark}</td>
                            <td className="py-3 px-6 text-right text-xs">
                              {canEditSub ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSubjectId(subId);
                                    if (r.sessionId?._id) setSessionId(String(r.sessionId._id));
                                    if (r.termId?._id) setTermId(String(r.termId._id));
                                    setViewMode('entry');
                                  }}
                                  className="text-xs font-semibold text-[#0B7A4B] hover:underline"
                                >
                                  {r.isPublished ? 'Edit (Admin)' : 'Edit Score'}
                                </button>
                              ) : (
                                <span className={r.isPublished ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                                  {r.isPublished ? 'Published' : 'Draft'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[#F3F8F4] border-t border-slate-200 text-sm font-semibold">
                      <tr>
                        <td colSpan={5} className="py-3 px-6 text-slate-700">
                          Overall Classified Summary ({studentMetrics.count} Subject{studentMetrics.count === 1 ? '' : 's'})
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                          {studentMetrics.totalObtained} / {studentMetrics.totalPossible}
                        </td>
                        <td colSpan={3} className="py-3 px-6 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                          Overall Average: {studentMetrics.average}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {showReportPreview && matchingReportCard && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">
                  TERM REPORT CARD PREVIEW — {selectedStudent.fullName}
                </p>
                <ReportCardDocument reportCard={matchingReportCard} schoolConfig={schoolConfig} />
              </div>
            )}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
