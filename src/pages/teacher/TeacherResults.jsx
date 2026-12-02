import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function TeacherResults() {
  const { user, profile } = useAuth();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [students, setStudents] = useState([]);
  const [scores, setScores] = useState({});
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (user?.role === 'teacher' && profile) {
      const cls = profile.assignedClasses || [];
      const subs = profile.assignedSubjects || [];
      setClasses(cls);
      setSubjects(subs);
      if (cls[0]) setClassId(String(cls[0]._id || cls[0]));
      if (subs[0]) setSubjectId(String(subs[0]._id || subs[0]));
    } else {
      Promise.all([api.get('/classes'), api.get('/subjects')]).then(([cRes, sRes]) => {
        const cls = cRes.data.classes || [];
        const subs = sRes.data || [];
        setClasses(cls);
        setSubjects(subs);
        if (cls[0]) setClassId(String(cls[0]._id));
        if (subs[0]) setSubjectId(String(subs[0]._id));
      });
    }
  }, [user, profile]);

  const loadScoreSheet = useCallback(async () => {
    if (!classId || !subjectId) return;
    const [stuRes, resRes] = await Promise.all([
      api.get(`/students?classId=${classId}&status=active`),
      api.get(`/results?classId=${classId}&subjectId=${subjectId}`),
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
      };
    }
    setStudents(stuList);
    setScores(nextScores);
    setLocked(anyLocked && user?.role !== 'admin');
  }, [classId, subjectId, user]);

  useEffect(() => {
    loadScoreSheet();
  }, [loadScoreSheet]);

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
      await api.post('/results/bulk', { classId, subjectId, entries });
      setMsg('Subject scores saved and graded automatically.');
      loadScoreSheet();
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
      await api.post('/report-cards/generate', { classId, publish: false });
      setMsg('Class draft report cards updated from recorded scores.');
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to generate report cards');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalLayout title="Enter Scores & Results" breadcrumb="Teacher Portal / Results">
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {classes.map((c) => (
                  <option key={c._id || c} value={c._id || c}>{c.name || c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {subjects.map((s) => (
                  <option key={s._id || s} value={s._id || s}>{s.name || s}</option>
                ))}
              </select>
            </div>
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
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || locked || students.length === 0}
              className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Subject Scores'}
            </button>
          </div>
        </div>

        {locked && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-sm text-amber-900">
            These results are published and locked. Contact an administrator for post-publication audited corrections.
          </div>
        )}
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-6 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold text-right">CA (0–20)</th>
                  <th className="py-3 px-4 font-semibold text-right">Test (0–20)</th>
                  <th className="py-3 px-4 font-semibold text-right">Exam (0–60)</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-6 font-semibold text-center">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((s) => {
                  const sid = String(s._id);
                  const row = scores[sid] || { caScore: 0, testScore: 0, examScore: 0, grade: '—' };
                  const total = Number(row.caScore || 0) + Number(row.testScore || 0) + Number(row.examScore || 0);
                  return (
                    <tr key={sid}>
                      <td className="py-3 px-6">
                        <span className="font-medium text-slate-900">{s.fullName}</span>
                        <span className="block font-mono text-xs text-slate-500">{s.studentId}</span>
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
                          className="w-20 px-2 py-1.5 text-right font-mono border border-slate-300 rounded"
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
                          className="w-20 px-2 py-1.5 text-right font-mono border border-slate-300 rounded"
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
                          className="w-20 px-2 py-1.5 text-right font-mono border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">{total}</td>
                      <td className="py-3 px-6 text-center font-mono font-bold">{row.grade}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
