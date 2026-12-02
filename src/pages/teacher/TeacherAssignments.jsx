import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function TeacherAssignments() {
  const { user, profile } = useAuth();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [materials, setMaterials] = useState([]);

  const [aForm, setAForm] = useState({ title: '', description: '', classId: '', subjectId: '', dueDate: '', maxScore: 20 });
  const [aFile, setAFile] = useState(null);
  const [mForm, setMForm] = useState({ title: '', description: '', classId: '', subjectId: '' });
  const [mFile, setMFile] = useState(null);

  const [subsModal, setSubsModal] = useState(null);
  const [gradeState, setGradeState] = useState({});
  const [msg, setMsg] = useState('');

  const loadAll = () => {
    Promise.all([api.get('/assignments'), api.get('/learning-materials')]).then(([aRes, mRes]) => {
      setAssignments(aRes.data || []);
      setMaterials(mRes.data || []);
    });
  };

  useEffect(() => {
    loadAll();
    if (user?.role === 'teacher' && profile) {
      const cls = profile.assignedClasses || [];
      const subs = profile.assignedSubjects || [];
      setClasses(cls);
      setSubjects(subs);
      const c0 = cls[0]?._id || cls[0] || '';
      const s0 = subs[0]?._id || subs[0] || '';
      setAForm((p) => ({ ...p, classId: c0, subjectId: s0 }));
      setMForm((p) => ({ ...p, classId: c0, subjectId: s0 }));
    } else {
      Promise.all([api.get('/classes'), api.get('/subjects')]).then(([cRes, sRes]) => {
        const cls = cRes.data.classes || [];
        const subs = sRes.data || [];
        setClasses(cls);
        setSubjects(subs);
        const c0 = cls[0]?._id || '';
        const s0 = subs[0]?._id || '';
        setAForm((p) => ({ ...p, classId: c0, subjectId: s0 }));
        setMForm((p) => ({ ...p, classId: c0, subjectId: s0 }));
      });
    }
  }, [user, profile]);

  const createAssignment = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(aForm).forEach(([k, v]) => fd.append(k, v));
    if (aFile) fd.append('attachment', aFile);
    await api.post('/assignments', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    setAForm((p) => ({ ...p, title: '', description: '' }));
    setAFile(null);
    setMsg('Assignment published and students notified.');
    loadAll();
  };

  const createMaterial = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(mForm).forEach(([k, v]) => fd.append(k, v));
    if (mFile) fd.append('file', mFile);
    await api.post('/learning-materials', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    setMForm((p) => ({ ...p, title: '', description: '' }));
    setMFile(null);
    setMsg('Learning material uploaded.');
    loadAll();
  };

  const openSubmissions = async (assignmentId) => {
    const { data } = await api.get(`/submissions/assignment/${assignmentId}`);
    setSubsModal(data);
    const init = {};
    for (const s of data.submissions || []) {
      init[String(s._id)] = { score: s.score ?? 0, feedback: s.feedback || '' };
    }
    setGradeState(init);
  };

  const gradeSubmission = async (subId) => {
    const g = gradeState[String(subId)];
    await api.put(`/submissions/${subId}/grade`, g);
    setMsg('Submission graded.');
    openSubmissions(subsModal.assignment._id);
  };

  return (
    <PortalLayout title="Assignments & Learning Materials" breadcrumb="Teacher Portal / Resources">
      <div className="space-y-6">
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create Assignment */}
          <form onSubmit={createAssignment} className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36] flex items-center gap-2">
              <Plus className="w-4 h-4" /> Create New Assignment
            </h2>
            <input
              type="text"
              required
              value={aForm.title}
              onChange={(e) => setAForm({ ...aForm, title: e.target.value })}
              placeholder="Assignment title"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={aForm.classId}
                onChange={(e) => setAForm({ ...aForm, classId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {classes.map((c) => (
                  <option key={c._id || c} value={c._id || c}>{c.name || c}</option>
                ))}
              </select>
              <select
                value={aForm.subjectId}
                onChange={(e) => setAForm({ ...aForm, subjectId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {subjects.map((s) => (
                  <option key={s._id || s} value={s._id || s}>{s.name || s}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={aForm.dueDate}
                onChange={(e) => setAForm({ ...aForm, dueDate: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="number"
                min={5}
                value={aForm.maxScore}
                onChange={(e) => setAForm({ ...aForm, maxScore: Number(e.target.value) })}
                placeholder="Max marks"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <textarea
              rows={2}
              required
              value={aForm.description}
              onChange={(e) => setAForm({ ...aForm, description: e.target.value })}
              placeholder="Instructions..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setAFile(e.target.files?.[0] || null)}
              className="text-xs text-slate-600 block"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md">
              Publish Assignment
            </button>
          </form>

          {/* Upload Material */}
          <form onSubmit={createMaterial} className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36] flex items-center gap-2">
              <Plus className="w-4 h-4" /> Upload Learning Material
            </h2>
            <input
              type="text"
              required
              value={mForm.title}
              onChange={(e) => setMForm({ ...mForm, title: e.target.value })}
              placeholder="Resource title (e.g. Week 5 Chemistry Notes)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={mForm.classId}
                onChange={(e) => setMForm({ ...mForm, classId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {classes.map((c) => (
                  <option key={c._id || c} value={c._id || c}>{c.name || c}</option>
                ))}
              </select>
              <select
                value={mForm.subjectId}
                onChange={(e) => setMForm({ ...mForm, subjectId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {subjects.map((s) => (
                  <option key={s._id || s} value={s._id || s}>{s.name || s}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={mForm.description}
              onChange={(e) => setMForm({ ...mForm, description: e.target.value })}
              placeholder="Summary of learning resource..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setMFile(e.target.files?.[0] || null)}
              className="text-xs text-slate-600 block"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md">
              Share Resource
            </button>
          </form>
        </div>

        {/* Active Assignments List */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-serif text-lg font-bold text-slate-900">Posted Assignments ({assignments.length})</h2>
          <div className="divide-y divide-slate-200">
            {assignments.map((a) => (
              <div key={a._id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{a.title}</p>
                  <p className="text-xs text-slate-500">
                    {a.classId?.name} · {a.subjectId?.name} · Due {a.dueDate} · {a.submissionCount || 0} submissions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openSubmissions(a._id)}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                >
                  Review &amp; Grade Submissions
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Shared Materials List */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <h2 className="font-serif text-lg font-bold text-slate-900">Shared Learning Materials ({materials.length})</h2>
          <div className="divide-y divide-slate-200">
            {materials.map((m) => (
              <div key={m._id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900 text-sm">{m.title}</p>
                  <p className="text-xs text-slate-500">{m.classId?.name} · {m.subjectId?.name}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.delete(`/learning-materials/${m._id}`);
                    loadAll();
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-700"
                  aria-label="Delete material"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {subsModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="font-serif text-xl font-bold text-[#0A5C36]">
                  Submissions: {subsModal.assignment?.title}
                </h3>
                <button type="button" onClick={() => setSubsModal(null)} className="text-xs font-semibold text-slate-600">
                  Close
                </button>
              </div>

              {subsModal.submissions.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No student submissions yet.</p>
              ) : (
                <div className="space-y-4">
                  {subsModal.submissions.map((sub) => {
                    const g = gradeState[String(sub._id)] || { score: 0, feedback: '' };
                    return (
                      <div key={sub._id} className="p-4 border border-slate-200 rounded-md space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {sub.studentId?.fullName} ({sub.studentId?.studentId})
                          </span>
                          <span className="text-xs font-semibold capitalize text-slate-600">{sub.status}</span>
                        </div>
                        {sub.content && <p className="text-slate-700 bg-[#F3F8F4] p-3 rounded">{sub.content}</p>}
                        {sub.fileUrl && (
                          <a
                            href={sub.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#0B7A4B] hover:underline inline-block"
                          >
                            Open Attached File ({sub.fileName || 'Document'})
                          </a>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
                          <input
                            type="number"
                            min={0}
                            max={subsModal.assignment?.maxScore || 20}
                            value={g.score}
                            onChange={(e) =>
                              setGradeState((p) => ({ ...p, [String(sub._id)]: { ...g, score: Number(e.target.value) } }))
                            }
                            className="px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={g.feedback}
                            onChange={(e) =>
                              setGradeState((p) => ({ ...p, [String(sub._id)]: { ...g, feedback: e.target.value } }))
                            }
                            placeholder="Teacher feedback"
                            className="sm:col-span-2 px-2.5 py-1.5 text-sm border border-slate-300 rounded"
                          />
                          <button
                            type="button"
                            onClick={() => gradeSubmission(sub._id)}
                            className="px-3 py-1.5 text-xs font-semibold bg-[#0A5C36] text-white rounded"
                          >
                            Save Grade
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
