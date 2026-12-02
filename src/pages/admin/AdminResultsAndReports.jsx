import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileSpreadsheet, Lock, Send } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import ReportCardDocument from '../../components/ReportCardDocument.jsx';
import api from '../../services/api.js';
import { exportRowsToExcel } from '../../utils/pdfReportCard.js';

export default function AdminResultsAndReports() {
  const [classes, setClasses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [terms, setTerms] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [classId, setClassId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [termId, setTermId] = useState('');
  const [subjectId, setSubjectId] = useState('');

  const [activeTab, setActiveTab] = useState('reports');
  const [reportCards, setReportCards] = useState([]);
  const [schoolConfig, setSchoolConfig] = useState(null);
  const [selectedCard, setSelectedCard] = useState(null);
  const [cardEdits, setCardEdits] = useState({});

  const [students, setStudents] = useState([]);
  const [scores, setScores] = useState({});
  const [correctionReason, setCorrectionReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api.get('/classes'), api.get('/subjects')])
      .then(([cRes, sRes]) => {
        const cls = cRes.data.classes || [];
        const sess = cRes.data.sessions || [];
        const trms = cRes.data.terms || [];
        const subs = sRes.data || [];

        setClasses(cls);
        setSessions(sess);
        setTerms(trms);
        setSubjects(subs);

        const curSess = sess.find((s) => s.isCurrent) || sess[0];
        const curTerm = trms.find((t) => t.isCurrent) || trms[0];
        if (cls[0]) setClassId(String(cls[0]._id));
        if (curSess) setSessionId(String(curSess._id));
        if (curTerm) setTermId(String(curTerm._id));
        if (subs[0]) setSubjectId(String(subs[0]._id));
      })
      .finally(() => setLoading(false));
  }, []);

  const loadReports = useCallback(async () => {
    if (!classId) return;
    const params = new URLSearchParams({ classId });
    if (sessionId) params.set('sessionId', sessionId);
    if (termId) params.set('termId', termId);

    const { data } = await api.get(`/report-cards?${params.toString()}`);
    const cards = data.reportCards || [];
    setReportCards(cards);
    setSchoolConfig(data.schoolConfig || null);

    const editMap = {};
    for (const c of cards) {
      editMap[c._id] = {
        teacherComment: c.teacherComment || '',
        principalComment: c.principalComment || '',
        promotionStatus: c.promotionStatus || 'Promoted / Good Standing',
      };
    }
    setCardEdits(editMap);
    if (selectedCard) {
      const updatedSelected = cards.find((c) => String(c._id) === String(selectedCard._id));
      setSelectedCard(updatedSelected || null);
    }
  }, [classId, sessionId, termId]);

  const loadScoreAudit = useCallback(async () => {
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

    const nextScores = {};
    for (const s of stuList) {
      const r = resMap.get(String(s._id));
      nextScores[String(s._id)] = {
        caScore: r?.caScore ?? 0,
        testScore: r?.testScore ?? 0,
        examScore: r?.examScore ?? 0,
        totalScore: r?.totalScore ?? 0,
        grade: r?.grade ?? '—',
        locked: Boolean(r?.locked),
        auditCount: Array.isArray(r?.auditTrail) ? r.auditTrail.length : 0,
      };
    }
    setStudents(stuList);
    setScores(nextScores);
  }, [classId, subjectId, sessionId, termId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    loadScoreAudit();
  }, [loadScoreAudit]);

  const handleGenerate = async (publish) => {
    if (!classId) return;
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const { data } = await api.post('/report-cards/generate', {
        classId,
        sessionId: sessionId || undefined,
        termId: termId || undefined,
        publish,
      });
      setMsg(
        publish
          ? `Approved, locked, and published ${data.count} class report card(s). Students have been notified.`
          : `Compiled ${data.count} draft report card(s) from current scores and attendance.`
      );
      await loadReports();
      await loadScoreAudit();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to process report cards');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSingleCard = async (cardId, publishNow = false) => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const edits = cardEdits[cardId] || {};
      await api.put(`/report-cards/${cardId}`, {
        ...edits,
        ...(publishNow ? { isPublished: true } : {}),
      });
      setMsg(publishNow ? 'Report card remarks saved and published.' : 'Report card remarks updated.');
      await loadReports();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to update report card');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCorrectedScores = async (e) => {
    e.preventDefault();
    if (!correctionReason.trim()) {
      setErr('Please enter an administrative correction reason for the audit trail.');
      return;
    }
    setBusy(true);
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
        correctionReason: correctionReason.trim(),
      });
      setCorrectionReason('');
      setMsg('Audited score correction saved. Re-compile report cards to refresh published snapshots.');
      await loadScoreAudit();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to save corrected scores');
    } finally {
      setBusy(false);
    }
  };

  const handleExcelExport = async (type) => {
    setBusy(true);
    setErr('');
    try {
      const { data } = await api.get('/admin/reports-export');
      if (type === 'students') {
        const rows = (data.students || []).map((s) => ({
          StudentID: s.studentId,
          FullName: s.fullName,
          Email: s.email,
          Class: s.classId?.name || '',
          Arm: s.armId?.name || '',
          Status: s.status,
          AdmissionDate: s.admissionDate || '',
        }));
        exportRowsToExcel(rows, 'Students', 'Crestview_Students_Directory.xlsx');
      } else if (type === 'results') {
        const rows = (data.results || []).map((r) => ({
          StudentID: r.studentId?.studentId || '',
          StudentName: r.studentId?.fullName || '',
          Class: r.classId?.name || '',
          Subject: r.subjectId?.name || '',
          CA: r.caScore,
          Test: r.testScore,
          Exam: r.examScore,
          Total: r.totalScore,
          Grade: r.grade,
          Remark: r.remark,
          Published: r.isPublished ? 'Yes' : 'No',
        }));
        exportRowsToExcel(rows, 'Academic_Results', 'Crestview_Academic_Results.xlsx');
      } else {
        const rows = (data.reportCards || []).map((rc) => ({
          StudentID: rc.studentId?.studentId || '',
          StudentName: rc.studentId?.fullName || '',
          Class: rc.classId?.name || '',
          Session: rc.sessionId?.name || '',
          Term: rc.termId?.name || '',
          AverageScore: rc.averageScore,
          Position: rc.classPosition || '',
          AttendancePct: rc.attendanceSummary?.percentage ?? '',
          PromotionStatus: rc.promotionStatus || '',
          Published: rc.isPublished ? 'Yes' : 'Draft',
        }));
        exportRowsToExcel(rows, 'Report_Cards', 'Crestview_Report_Cards_Summary.xlsx');
      }
      setMsg('Excel report exported successfully.');
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to export Excel file');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalLayout title="Results, Report Cards & Exports" breadcrumb="Admin Console / Results & Report Cards">
      <div className="space-y-6">
        {/* Filter & Publishing Bar */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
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
                    <option key={s._id} value={s._id}>{s.name}</option>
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
                      {t.sessionId?.name ? `${t.sessionId.name} · ` : ''}{t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !classId}
                onClick={() => handleGenerate(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-800 rounded-md bg-white hover:bg-slate-50 disabled:opacity-50"
              >
                Compile Draft Report Cards
              </button>
              <button
                type="button"
                disabled={busy || !classId}
                onClick={() => handleGenerate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Approve &amp; Publish Class Cards
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-1 p-1 bg-[#F3F8F4] border border-slate-200 rounded-md">
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`px-3 py-1.5 text-xs font-semibold rounded ${
                  activeTab === 'reports' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Report Cards ({reportCards.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('corrections')}
                className={`px-3 py-1.5 text-xs font-semibold rounded ${
                  activeTab === 'corrections' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Audited Score Corrections
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExcelExport('students')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Students Excel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExcelExport('results')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Results Excel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExcelExport('reportCards')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Report Cards Excel
              </button>
            </div>
          </div>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {loading ? (
          <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
        ) : activeTab === 'reports' ? (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Class Report Cards Ledger</h2>
                <span className="text-xs text-slate-500">Review remarks, publish, or inspect official PDF</span>
              </div>
              {reportCards.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No report cards compiled for this class/term yet. Click &quot;Compile Draft Report Cards&quot; above.
                </p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {reportCards.map((rc) => {
                    const edit = cardEdits[rc._id] || {};
                    return (
                      <div key={rc._id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2.5">
                              <h3 className="font-semibold text-slate-900">{rc.studentId?.fullName || 'Student'}</h3>
                              <span className="font-mono text-xs text-slate-500">{rc.studentId?.studentId}</span>
                              <span
                                className={`text-xs font-semibold ${
                                  rc.isPublished ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {rc.isPublished ? 'Published & Locked' : 'Draft'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                              Average: {rc.averageScore}% · Subjects: {rc.resultsSnapshot?.length || 0} · Attendance:{' '}
                              {rc.attendanceSummary?.percentage ?? 100}%
                              {rc.classPosition ? ` · Rank ${rc.classPosition}/${rc.classSize || '—'}` : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedCard(selectedCard?._id === rc._id ? null : rc)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {selectedCard?._id === rc._id ? 'Hide Preview' : 'Preview & PDF'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateSingleCard(rc._id, false)}
                              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                            >
                              Save Remarks
                            </button>
                            {!rc.isPublished && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleUpdateSingleCard(rc._id, true)}
                                className="px-3 py-1.5 text-xs font-semibold bg-[#0A5C36] text-white rounded hover:bg-[#0E7344]"
                              >
                                Publish
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Teacher&apos;s Comment
                            </label>
                            <input
                              type="text"
                              value={edit.teacherComment || ''}
                              onChange={(e) =>
                                setCardEdits((p) => ({
                                  ...p,
                                  [rc._id]: { ...edit, teacherComment: e.target.value },
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Principal&apos;s Remark
                            </label>
                            <input
                              type="text"
                              value={edit.principalComment || ''}
                              onChange={(e) =>
                                setCardEdits((p) => ({
                                  ...p,
                                  [rc._id]: { ...edit, principalComment: e.target.value },
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Promotion Status
                            </label>
                            <select
                              value={edit.promotionStatus || 'Promoted / Good Standing'}
                              onChange={(e) =>
                                setCardEdits((p) => ({
                                  ...p,
                                  [rc._id]: { ...edit, promotionStatus: e.target.value },
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="Promoted / Good Standing">Promoted / Good Standing</option>
                              <option value="Promoted on Trial">Promoted on Trial</option>
                              <option value="Advised to Repeat Class">Advised to Repeat Class</option>
                              <option value="Retained">Retained</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedCard && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">
                  OFFICIAL TRANSCRIPT PREVIEW — {selectedCard.studentId?.fullName}
                </p>
                <ReportCardDocument reportCard={selectedCard} schoolConfig={schoolConfig} />
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveCorrectedScores} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[260px]">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Required Audit Correction Reason
                </label>
                <input
                  type="text"
                  required
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="e.g. Verified script remarking approved by Principal"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={busy || students.length === 0}
                className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Authorize & Save Correction'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold text-right">CA (0–20)</th>
                    <th className="py-3 px-4 font-semibold text-right">Test (0–20)</th>
                    <th className="py-3 px-4 font-semibold text-right">Exam (0–60)</th>
                    <th className="py-3 px-4 font-semibold text-right">Total</th>
                    <th className="py-3 px-4 font-semibold text-center">Grade</th>
                    <th className="py-3 px-4 font-semibold text-right">Status &amp; Audits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.map((s) => {
                    const sid = String(s._id);
                    const row = scores[sid] || { caScore: 0, testScore: 0, examScore: 0, grade: '—', locked: false, auditCount: 0 };
                    const total = Number(row.caScore || 0) + Number(row.testScore || 0) + Number(row.examScore || 0);
                    return (
                      <tr key={sid}>
                        <td className="py-3 px-4">
                          <span className="font-medium text-slate-900">{s.fullName}</span>
                          <span className="block font-mono text-xs text-slate-500">{s.studentId}</span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={row.caScore}
                            onChange={(e) =>
                              setScores((p) => ({ ...p, [sid]: { ...row, caScore: e.target.value } }))
                            }
                            className="w-20 px-2 py-1 text-right font-mono border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={row.testScore}
                            onChange={(e) =>
                              setScores((p) => ({ ...p, [sid]: { ...row, testScore: e.target.value } }))
                            }
                            className="w-20 px-2 py-1 text-right font-mono border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={row.examScore}
                            onChange={(e) =>
                              setScores((p) => ({ ...p, [sid]: { ...row, examScore: e.target.value } }))
                            }
                            className="w-20 px-2 py-1 text-right font-mono border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">{total}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold">{row.grade}</td>
                        <td className="py-3 px-4 text-right text-xs text-slate-600">
                          {row.locked ? (
                            <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                              <Lock className="w-3 h-3" /> Locked · {row.auditCount} edit(s)
                            </span>
                          ) : (
                            <span>Editable · {row.auditCount} edit(s)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </form>
        )}
      </div>
    </PortalLayout>
  );
}
