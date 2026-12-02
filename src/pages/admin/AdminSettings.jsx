import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';
import api from '../../services/api.js';

export default function AdminSettings() {
  const { reloadSchool } = useSchool();
  const [config, setConfig] = useState(null);
  const [logs, setLogs] = useState([]);
  const [milestone, setMilestone] = useState({ date: '', title: '', category: 'Academic' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api.get('/admin/config'), api.get('/admin/audit-logs')]).then(([cRes, lRes]) => {
      setConfig(cRes.data);
      setLogs(lRes.data || []);
    });
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const { data } = await api.put('/admin/config', config);
      setConfig(data);
      await reloadSchool();
      setMsg('School configuration and grading scale saved.');
    } catch (error) {
      setErr(error.response?.data?.error || 'Unable to save school settings');
    } finally {
      setSaving(false);
    }
  };

  const updateScaleRow = (index, field, value) => {
    setConfig((prev) => {
      const next = [...(prev.gradingScale || [])];
      next[index] = {
        ...next[index],
        [field]: field === 'minScore' || field === 'maxScore' ? Number(value) : value,
      };
      return { ...prev, gradingScale: next };
    });
  };

  const addMilestone = () => {
    if (!milestone.date || !milestone.title) return;
    setConfig((prev) => ({
      ...prev,
      academicCalendar: [...(prev.academicCalendar || []), milestone],
    }));
    setMilestone({ date: '', title: '', category: 'Academic' });
  };

  if (!config) {
    return (
      <PortalLayout title="School & Grading Settings" breadcrumb="Admin Console / Settings">
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </PortalLayout>
    );
  }

  return (
    <PortalLayout title="School & Grading Settings" breadcrumb="Admin Console / Settings">
      <div className="space-y-6">
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        <form onSubmit={handleSave} className="space-y-6">
          {/* School Branding & Identity */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Institutional Identity &amp; Branding</h2>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save All Settings'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">School Name</label>
                <input
                  type="text"
                  required
                  value={config.schoolName || ''}
                  onChange={(e) => setConfig({ ...config, schoolName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">School Motto</label>
                <input
                  type="text"
                  value={config.motto || ''}
                  onChange={(e) => setConfig({ ...config, motto: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Official Email</label>
                <input
                  type="email"
                  value={config.email || ''}
                  onChange={(e) => setConfig({ ...config, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={config.phone || ''}
                  onChange={(e) => setConfig({ ...config, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">School Address</label>
                <input
                  type="text"
                  value={config.address || ''}
                  onChange={(e) => setConfig({ ...config, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Principal&apos;s Name</label>
                <input
                  type="text"
                  value={config.principalName || ''}
                  onChange={(e) => setConfig({ ...config, principalName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Principal&apos;s Title</label>
                <input
                  type="text"
                  value={config.principalTitle || ''}
                  onChange={(e) => setConfig({ ...config, principalTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Principal&apos;s Welcome Message</label>
                <textarea
                  rows={3}
                  value={config.principalMessage || ''}
                  onChange={(e) => setConfig({ ...config, principalMessage: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Next Term Resumption Date</label>
                <input
                  type="date"
                  value={config.nextResumptionDate || ''}
                  onChange={(e) => setConfig({ ...config, nextResumptionDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center pt-5">
                <label className="inline-flex items-center gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={Boolean(config.showClassPosition)}
                    onChange={(e) => setConfig({ ...config, showClassPosition: e.target.checked })}
                  />
                  Display class position/rank on official report cards
                </label>
              </div>
            </div>
          </section>

          {/* Configurable Grading Scale */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Configurable Grading Scale (100-Point System)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Boundaries automatically apply when computing grades and compiling report cards.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    gradingScale: [...(config.gradingScale || []), { grade: 'P', minScore: 0, maxScore: 0, remark: 'Custom' }],
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" /> Add Band
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Grade</th>
                    <th className="py-2.5 px-4 font-semibold">Min Score</th>
                    <th className="py-2.5 px-4 font-semibold">Max Score</th>
                    <th className="py-2.5 px-4 font-semibold">Official Remark</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(config.gradingScale || []).map((band, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-4">
                        <input
                          type="text"
                          value={band.grade}
                          onChange={(e) => updateScaleRow(idx, 'grade', e.target.value)}
                          className="w-16 px-2 py-1 font-mono font-bold border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={band.minScore}
                          onChange={(e) => updateScaleRow(idx, 'minScore', e.target.value)}
                          className="w-20 px-2 py-1 font-mono border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={band.maxScore}
                          onChange={(e) => updateScaleRow(idx, 'maxScore', e.target.value)}
                          className="w-20 px-2 py-1 font-mono border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="text"
                          value={band.remark}
                          onChange={(e) => updateScaleRow(idx, 'remark', e.target.value)}
                          className="w-full px-2 py-1 border border-slate-300 rounded"
                        />
                      </td>
                      <td className="py-2 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setConfig({
                              ...config,
                              gradingScale: config.gradingScale.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Academic Calendar Milestones */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Public Academic Calendar Milestones</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="date"
                value={milestone.date}
                onChange={(e) => setMilestone({ ...milestone, date: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={milestone.title}
                onChange={(e) => setMilestone({ ...milestone, title: e.target.value })}
                placeholder="Milestone Title"
                className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <button
                type="button"
                onClick={addMilestone}
                className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Add Milestone
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {(config.academicCalendar || []).map((m, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono text-xs text-slate-500 mr-3">{m.date}</span>
                    <span className="font-medium text-slate-900">{m.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        academicCalendar: config.academicCalendar.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-slate-400 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </form>

        {/* System Audit Trail */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Security &amp; Academic Audit Trail</h2>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Actor</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Resource</th>
                  <th className="py-2.5 px-4 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {log.userName} ({log.role})
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#0A5C36]">{log.action}</td>
                    <td className="py-2.5 px-4 text-slate-600">{log.resource}</td>
                    <td className="py-2.5 px-4 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PortalLayout>
  );
}
