import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function AdminTeachers() {
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    department: 'Sciences & Mathematics',
    qualification: 'B.Ed. / M.Sc.',
    phone: '',
    assignedClasses: [],
    assignedSubjects: [],
  });
  const [msg, setMsg] = useState('');

  const load = () => {
    Promise.all([api.get('/teachers'), api.get('/classes'), api.get('/subjects')]).then(([tRes, cRes, sRes]) => {
      setTeachers(tRes.data || []);
      setClasses(cRes.data.classes || []);
      setSubjects(sRes.data || []);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const toggleItem = (arr, id) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post('/teachers', form);
    setShowAdd(false);
    setForm({
      fullName: '',
      email: '',
      password: '',
      department: 'Sciences & Mathematics',
      qualification: 'B.Ed. / M.Sc.',
      phone: '',
      assignedClasses: [],
      assignedSubjects: [],
    });
    setMsg('Teacher account created and assigned.');
    load();
  };

  const toggleActive = async (t) => {
    await api.put(`/teachers/${t._id}`, { isActive: !t.isActive });
    setMsg(`Teacher account ${!t.isActive ? 'activated' : 'deactivated'}.`);
    load();
  };

  return (
    <PortalLayout title="Teachers & Class Assignments" breadcrumb="Admin Console / Teachers">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600">Manage teacher profiles, class allocations, and subject assignments.</p>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md"
          >
            <Plus className="w-4 h-4" /> Add Teacher
          </button>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        {showAdd && (
          <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Add New Teacher</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Full Name"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Email"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Initial Password"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Department"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="Qualification"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Phone"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-[#F3F8F4] border border-slate-200 rounded">
                <p className="font-semibold text-slate-800 mb-2">Assign Classes</p>
                <div className="flex flex-wrap gap-3">
                  {classes.map((c) => (
                    <label key={c._id} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.assignedClasses.includes(c._id)}
                        onChange={() =>
                          setForm((p) => ({ ...p, assignedClasses: toggleItem(p.assignedClasses, c._id) }))
                        }
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
              <div className="p-3 bg-[#F3F8F4] border border-slate-200 rounded">
                <p className="font-semibold text-slate-800 mb-2">Assign Subjects</p>
                <div className="flex flex-wrap gap-3">
                  {subjects.map((s) => (
                    <label key={s._id} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={form.assignedSubjects.includes(s._id)}
                        onChange={() =>
                          setForm((p) => ({ ...p, assignedSubjects: toggleItem(p.assignedSubjects, s._id) }))
                        }
                      />
                      {s.name}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md">
              Save Teacher Account
            </button>
          </form>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-6 font-semibold">Staff ID</th>
                  <th className="py-3 px-4 font-semibold">Teacher Name</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold">Assigned Classes &amp; Subjects</th>
                  <th className="py-3 px-6 font-semibold text-right">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {teachers.map((t) => (
                  <tr key={t._id}>
                    <td className="py-3 px-6 font-mono text-xs text-slate-600">{t.staffId}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900">{t.fullName}</span>
                      <span className="block text-xs text-slate-500">{t.email}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{t.department}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>Classes: {(t.assignedClasses || []).map((c) => c.name).join(', ') || 'None'}</div>
                      <div>Subjects: {(t.assignedSubjects || []).map((s) => s.name).join(', ') || 'None'}</div>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => toggleActive(t)}
                        className={`px-3 py-1 text-xs font-semibold rounded border ${
                          t.isActive
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-slate-100 border-slate-300 text-slate-600'
                        }`}
                      >
                        {t.isActive ? 'Active (Deactivate)' : 'Inactive (Activate)'}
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
