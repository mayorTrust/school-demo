import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function AdminAcademics() {
  const [classes, setClasses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [terms, setTerms] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [timetable, setTimetable] = useState([]);

  const [sessionForm, setSessionForm] = useState({ name: '', startDate: '', endDate: '', isCurrent: true });
  const [termForm, setTermForm] = useState({ sessionId: '', name: 'Second Term', startDate: '', endDate: '', isCurrent: false });
  const [subForm, setSubForm] = useState({ name: '', code: '', department: 'Sciences', level: 'both', classes: [] });
  const [ttForm, setTtForm] = useState({
    classId: '',
    subjectId: '',
    teacherId: '',
    dayOfWeek: 'Monday',
    startTime: '12:00',
    endTime: '13:00',
    room: 'Room 102',
  });
  const [msg, setMsg] = useState('');

  const load = () => {
    Promise.all([api.get('/classes'), api.get('/subjects'), api.get('/teachers'), api.get('/timetable')]).then(
      ([cRes, sRes, tRes, ttRes]) => {
        const cls = cRes.data.classes || [];
        const sess = cRes.data.sessions || [];
        const trms = cRes.data.terms || [];
        const subs = sRes.data || [];
        const tchs = tRes.data || [];

        setClasses(cls);
        setSessions(sess);
        setTerms(trms);
        setSubjects(subs);
        setTeachers(tchs);
        setTimetable(ttRes.data || []);

        setTermForm((p) => ({ ...p, sessionId: p.sessionId || sess[0]?._id || '' }));
        setTtForm((p) => ({
          ...p,
          classId: p.classId || cls[0]?._id || '',
          subjectId: p.subjectId || subs[0]?._id || '',
          teacherId: p.teacherId || tchs[0]?._id || '',
        }));
      }
    );
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateSession = async (e) => {
    e.preventDefault();
    await api.post('/classes/sessions', sessionForm);
    setSessionForm({ name: '', startDate: '', endDate: '', isCurrent: false });
    setMsg('Academic session created.');
    load();
  };

  const handleCreateTerm = async (e) => {
    e.preventDefault();
    await api.post('/classes/terms', termForm);
    setMsg('Term created.');
    load();
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    await api.post('/subjects', {
      ...subForm,
      classes: subForm.classes.length > 0 ? subForm.classes : classes.map((c) => c._id),
    });
    setSubForm({ name: '', code: '', department: 'Sciences', level: 'both', classes: [] });
    setMsg('Subject added to curriculum.');
    load();
  };

  const handleAddTimetable = async (e) => {
    e.preventDefault();
    await api.post('/timetable', ttForm);
    setMsg('Timetable period added.');
    load();
  };

  return (
    <PortalLayout title="Academics, Sessions & Timetable" breadcrumb="Admin Console / Academics">
      <div className="space-y-6">
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        {/* Sessions & Terms */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Academic Sessions</h2>
            <div className="divide-y divide-slate-200">
              {sessions.map((s) => (
                <div key={s._id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">{s.name}</span>
                    <span className="block text-xs font-mono text-slate-500">
                      {s.startDate} to {s.endDate}
                    </span>
                  </div>
                  {s.isCurrent ? (
                    <span className="text-xs font-semibold text-emerald-700">Active Session</span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.put(`/classes/sessions/${s._id}/activate`);
                        load();
                      }}
                      className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                    >
                      Set Current
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateSession} className="pt-3 border-t border-slate-200 grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={sessionForm.name}
                onChange={(e) => setSessionForm({ ...sessionForm, name: e.target.value })}
                placeholder="2027/2028"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="date"
                required
                value={sessionForm.startDate}
                onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="date"
                required
                value={sessionForm.endDate}
                onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button type="submit" className="col-span-3 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded">
                Create Academic Session
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Academic Terms</h2>
            <div className="divide-y divide-slate-200 max-h-56 overflow-y-auto">
              {terms.map((t) => (
                <div key={t._id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">
                      {t.sessionId?.name} · {t.name}
                    </span>
                    <span className="block text-xs font-mono text-slate-500">
                      {t.startDate} to {t.endDate}
                    </span>
                  </div>
                  {t.isCurrent ? (
                    <span className="text-xs font-semibold text-emerald-700">Active Term</span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.put(`/classes/terms/${t._id}/activate`);
                        load();
                      }}
                      className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                    >
                      Activate
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateTerm} className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2">
              <select
                value={termForm.sessionId}
                onChange={(e) => setTermForm({ ...termForm, sessionId: e.target.value })}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                {sessions.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
              <select
                value={termForm.name}
                onChange={(e) => setTermForm({ ...termForm, name: e.target.value })}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>
              <input
                type="date"
                required
                value={termForm.startDate}
                onChange={(e) => setTermForm({ ...termForm, startDate: e.target.value })}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <input
                type="date"
                required
                value={termForm.endDate}
                onChange={(e) => setTermForm({ ...termForm, endDate: e.target.value })}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
              />
              <button type="submit" className="col-span-2 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded">
                Create Term
              </button>
            </form>
          </div>
        </div>

        {/* Subjects */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Curriculum Subjects ({subjects.length})</h2>
          <form onSubmit={handleCreateSubject} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={subForm.name}
              onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
              placeholder="Subject Name"
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={subForm.code}
              onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
              placeholder="Code (e.g. GEO)"
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={subForm.department}
              onChange={(e) => setSubForm({ ...subForm, department: e.target.value })}
              placeholder="Department"
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <select
              value={subForm.level}
              onChange={(e) => setSubForm({ ...subForm, level: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="both">JSS &amp; SSS</option>
              <option value="junior">JSS Only</option>
              <option value="senior">SSS Only</option>
            </select>
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md">
              Add Subject
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {subjects.map((sub) => (
              <div key={sub._id} className="p-3 border border-slate-200 rounded text-sm flex items-center justify-between">
                <div>
                  <span className="font-mono text-xs text-slate-500">{sub.code}</span>
                  <p className="font-semibold text-slate-900">{sub.name}</p>
                </div>
                <span className="text-xs text-slate-500 capitalize">{sub.level}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Timetable Builder */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Timetable Management</h2>
          <form onSubmit={handleAddTimetable} className="grid grid-cols-2 sm:grid-cols-7 gap-2">
            <select
              value={ttForm.classId}
              onChange={(e) => setTtForm({ ...ttForm, classId: e.target.value })}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded bg-white"
            >
              {classes.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
            <select
              value={ttForm.subjectId}
              onChange={(e) => setTtForm({ ...ttForm, subjectId: e.target.value })}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded bg-white"
            >
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
            <select
              value={ttForm.teacherId}
              onChange={(e) => setTtForm({ ...ttForm, teacherId: e.target.value })}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded bg-white"
            >
              {teachers.map((t) => (
                <option key={t._id} value={t._id}>{t.fullName}</option>
              ))}
            </select>
            <select
              value={ttForm.dayOfWeek}
              onChange={(e) => setTtForm({ ...ttForm, dayOfWeek: e.target.value })}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded bg-white"
            >
              {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              type="time"
              value={ttForm.startTime}
              onChange={(e) => setTtForm({ ...ttForm, startTime: e.target.value })}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded"
            />
            <input
              type="time"
              value={ttForm.endTime}
              onChange={(e) => setTtForm({ ...ttForm, endTime: e.target.value })}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded"
            />
            <button type="submit" className="px-3 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded">
              Add Period
            </button>
          </form>

          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3">Day</th>
                  <th className="py-2 px-3">Time</th>
                  <th className="py-2 px-3">Class</th>
                  <th className="py-2 px-3">Subject</th>
                  <th className="py-2 px-3">Teacher</th>
                  <th className="py-2 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {timetable.map((t) => (
                  <tr key={t._id}>
                    <td className="py-2 px-3 font-semibold">{t.dayOfWeek}</td>
                    <td className="py-2 px-3 font-mono">{t.startTime}–{t.endTime}</td>
                    <td className="py-2 px-3">{t.classId?.name}</td>
                    <td className="py-2 px-3">{t.subjectId?.name}</td>
                    <td className="py-2 px-3">{t.teacherId?.fullName}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/timetable/${t._id}`);
                          load();
                        }}
                        className="text-slate-400 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
