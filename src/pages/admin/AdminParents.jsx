import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function AdminParents() {
  const [parents, setParents] = useState([]);
  const [students, setStudents] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingParent, setEditingParent] = useState(null);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    relationship: 'Mother',
    occupation: '',
    address: '',
    children: [],
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([api.get('/parents'), api.get('/students?status=active')]);
    setParents(pRes.data || []);
    setStudents(sRes.data || []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleChild = (arr, id) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.post('/parents', form);
      setShowAdd(false);
      setForm({
        fullName: '',
        email: '',
        password: '',
        phone: '',
        relationship: 'Mother',
        occupation: '',
        address: '',
        children: [],
      });
      setMsg('Parent account created and linked to selected ward(s).');
      loadData();
    } catch (error) {
      setErr(error.response?.data?.error || 'Unable to create parent account');
    }
  };

  const handleUpdateLinks = async (e) => {
    e.preventDefault();
    if (!editingParent) return;
    setMsg('');
    setErr('');
    try {
      await api.put(`/parents/${editingParent._id}`, {
        fullName: editingParent.fullName,
        phone: editingParent.phone,
        relationship: editingParent.relationship,
        address: editingParent.address,
        children: editingParent.childrenIds,
      });
      setEditingParent(null);
      setMsg('Parent account and ward links updated.');
      loadData();
    } catch (error) {
      setErr(error.response?.data?.error || 'Unable to update parent account');
    }
  };

  const toggleActive = async (p) => {
    await api.put(`/parents/${p._id}`, { isActive: !p.isActive });
    setMsg(`Parent account ${!p.isActive ? 'activated' : 'deactivated'}.`);
    loadData();
  };

  return (
    <PortalLayout title="Parents & Ward Linking" breadcrumb="Admin Console / Parents & Guardians">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-600">
            Create parent/guardian accounts and link them to one or more enrolled students.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingParent(null);
              setShowAdd((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
          >
            <Plus className="w-4 h-4" /> Register Parent / Guardian
          </button>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {showAdd && (
          <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Register Parent Account</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Full Name (e.g. Mr. Kayode Balogun)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Parent Email Address"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Initial Password (min 8 chars)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Phone Number"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={form.relationship}
                onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                placeholder="Relationship (Mother/Father)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={form.occupation}
                onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                placeholder="Occupation (optional)"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Home Address"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="p-4 bg-[#F3F8F4] border border-slate-200 rounded">
              <p className="text-xs font-semibold text-slate-800 mb-2">Link Enrolled Student Ward(s)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {students.map((s) => (
                  <label key={s._id} className="inline-flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.children.includes(String(s._id))}
                      onChange={() =>
                        setForm((p) => ({ ...p, children: toggleChild(p.children, String(s._id)) }))
                      }
                    />
                    <span>
                      {s.fullName} <span className="font-mono text-slate-500">({s.studentId} · {s.classId?.name})</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md">
                Save Parent Account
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

        {editingParent && (
          <form onSubmit={handleUpdateLinks} className="bg-white border border-[#0A5C36] rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
              Edit Parent &amp; Linked Wards — {editingParent.fullName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                value={editingParent.fullName}
                onChange={(e) => setEditingParent({ ...editingParent, fullName: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="tel"
                value={editingParent.phone || ''}
                onChange={(e) => setEditingParent({ ...editingParent, phone: e.target.value })}
                placeholder="Phone"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={editingParent.address || ''}
                onChange={(e) => setEditingParent({ ...editingParent, address: e.target.value })}
                placeholder="Address"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="p-4 bg-[#F3F8F4] border border-slate-200 rounded">
              <p className="text-xs font-semibold text-slate-800 mb-2">Linked Student Ward(s)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {students.map((s) => (
                  <label key={s._id} className="inline-flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={editingParent.childrenIds.includes(String(s._id))}
                      onChange={() =>
                        setEditingParent((p) => ({
                          ...p,
                          childrenIds: toggleChild(p.childrenIds, String(s._id)),
                        }))
                      }
                    />
                    <span>
                      {s.fullName} <span className="font-mono text-slate-500">({s.studentId} · {s.classId?.name})</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md">
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingParent(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-md"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-6 font-semibold">Parent ID</th>
                  <th className="py-3 px-4 font-semibold">Parent / Guardian</th>
                  <th className="py-3 px-4 font-semibold">Phone &amp; Relationship</th>
                  <th className="py-3 px-4 font-semibold">Linked Student Ward(s)</th>
                  <th className="py-3 px-6 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {parents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-slate-500">
                      No parent accounts registered yet.
                    </td>
                  </tr>
                ) : (
                  parents.map((p) => (
                    <tr key={p._id}>
                      <td className="py-3 px-6 font-mono text-xs text-slate-600">{p.parentId}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{p.fullName}</span>
                        <span className="block text-xs text-slate-500">{p.email}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{p.phone || '—'}</div>
                        <div className="text-slate-500">{p.relationship || 'Guardian'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {(p.children || []).length === 0 ? (
                          <span className="text-slate-400">No wards linked</span>
                        ) : (
                          (p.children || []).map((c) => (
                            <div key={c._id}>
                              {c.fullName}{' '}
                              <span className="font-mono text-slate-500">
                                ({c.studentId} · {c.classId?.name || ''})
                              </span>
                            </div>
                          ))
                        )}
                      </td>
                      <td className="py-3 px-6 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAdd(false);
                            setEditingParent({
                              ...p,
                              childrenIds: (p.children || []).map((c) => String(c._id)),
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                        >
                          <Edit2 className="w-3 h-3" /> Edit Wards
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(p)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                            p.isActive
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-slate-100 border-slate-300 text-slate-600'
                          }`}
                        >
                          {p.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
