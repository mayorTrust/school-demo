import { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function AdminStudents() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [arms, setArms] = useState([]);
  const [filterClass, setFilterClass] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [promoteClassId, setPromoteClassId] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    studentId: '',
    gender: 'Female',
    classId: '',
    armId: '',
    guardianName: '',
    guardianPhone: '',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    const [clsRes, stuRes] = await Promise.all([
      api.get('/classes'),
      api.get(`/students?${filterClass ? `classId=${filterClass}&` : ''}${search ? `search=${encodeURIComponent(search)}` : ''}`),
    ]);
    const cls = clsRes.data.classes || [];
    const armList = clsRes.data.arms || [];
    setClasses(cls);
    setArms(armList);
    setStudents(stuRes.data || []);
    if (cls[0]) {
      setForm((p) => ({ ...p, classId: p.classId || String(cls[0]._id) }));
      setPromoteClassId((p) => p || String(cls[0]._id));
    }
  }, [filterClass, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.post('/students', form);
      setShowAdd(false);
      setForm((p) => ({ ...p, fullName: '', email: '', password: '', studentId: '' }));
      setMsg('Student registered successfully.');
      loadData();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to register student');
    }
  };

  const handlePromoteSelected = async () => {
    if (selectedIds.size === 0 || !promoteClassId) return;
    await api.post('/students/promote', {
      studentIds: Array.from(selectedIds),
      targetClassId: promoteClassId,
    });
    setSelectedIds(new Set());
    setMsg('Selected students promoted.');
    loadData();
  };

  const handleStatusChange = async (id, status) => {
    await api.put(`/students/${id}`, { status });
    setMsg(`Student status updated to ${status}.`);
    loadData();
  };

  return (
    <PortalLayout title="Student Directory & Promotion" breadcrumb="Admin Console / Students">
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, ID, email..."
                className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md w-64"
              />
            </div>
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
          >
            <Plus className="w-4 h-4" /> Register Student
          </button>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {showAdd && (
          <form onSubmit={handleRegister} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Register New Student</h2>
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
                placeholder="Student Email"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Initial Password (min 8)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <input
                type="text"
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                placeholder="Student ID (auto if blank)"
                className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
              <select
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
              <select
                value={form.armId}
                onChange={(e) => setForm({ ...form, armId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="">Select Arm</option>
                {arms
                  .filter((a) => String(a.classId) === String(form.classId))
                  .map((a) => (
                    <option key={a._id} value={a._id}>Arm {a.name}</option>
                  ))}
              </select>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                placeholder="Guardian Name"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="tel"
                value={form.guardianPhone}
                onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                placeholder="Guardian Phone"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="flex gap-2">
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md">
                Save Student Record
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-md"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {selectedIds.size > 0 && (
          <div className="bg-[#0A5C36] text-white rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
            <span className="text-sm font-medium">{selectedIds.size} student(s) selected for promotion</span>
            <div className="flex items-center gap-2">
              <select
                value={promoteClassId}
                onChange={(e) => setPromoteClassId(e.target.value)}
                className="px-3 py-1.5 text-sm text-slate-900 bg-white rounded"
              >
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handlePromoteSelected}
                className="px-4 py-1.5 text-xs font-semibold bg-[#B68D40] text-white rounded"
              >
                Promote to Class
              </button>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 w-10"></th>
                  <th className="py-3 px-4 font-semibold">Student ID</th>
                  <th className="py-3 px-4 font-semibold">Full Name</th>
                  <th className="py-3 px-4 font-semibold">Class &amp; Arm</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-6 font-semibold text-right">Manage Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((s) => {
                  const checked = selectedIds.has(String(s._id));
                  return (
                    <tr key={s._id}>
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selectedIds);
                            if (checked) next.delete(String(s._id));
                            else next.add(String(s._id));
                            setSelectedIds(next);
                          }}
                        />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{s.studentId}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{s.fullName}</span>
                        <span className="block text-xs text-slate-500">{s.email}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {s.classId?.name} {s.armId?.name || ''}
                      </td>
                      <td className="py-3 px-4 capitalize text-xs font-semibold">{s.status}</td>
                      <td className="py-3 px-6 text-right">
                        <select
                          value={s.status}
                          onChange={(e) => handleStatusChange(s._id, e.target.value)}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                        >
                          <option value="active">Active</option>
                          <option value="graduated">Graduated</option>
                          <option value="transferred">Transferred</option>
                          <option value="withdrawn">Withdrawn</option>
                        </select>
                      </td>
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
