import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import { formatNaira, formatTransport } from '../../../utils/financeHelpers.js';

export default function FinanceTransportation() {
  const periods = useFinancePeriods();
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('two_way');
  const [form, setForm] = useState({
    oneWayAmount: 0,
    twoWayAmount: 0,
    description: '',
    refreshUnpaidInvoices: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    if (!periods.ready) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (periods.sessionId) params.set('sessionId', periods.sessionId);
      if (periods.termId) params.set('termId', periods.termId);
      const res = await api.get(`/finance/transportation?${params.toString()}`);
      setData(res.data);
      setForm((p) => ({
        ...p,
        oneWayAmount: res.data.config?.oneWayAmount ?? 0,
        twoWayAmount: res.data.config?.twoWayAmount ?? 0,
        description: res.data.config?.description || '',
      }));
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to load transportation settings.');
    } finally {
      setLoading(false);
    }
  }, [periods.ready, periods.sessionId, periods.termId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const { data: res } = await api.put('/finance/transportation', {
        sessionId: periods.sessionId,
        termId: periods.termId,
        oneWayAmount: Number(form.oneWayAmount || 0),
        twoWayAmount: Number(form.twoWayAmount || 0),
        description: form.description,
        refreshUnpaidInvoices: form.refreshUnpaidInvoices,
      });
      setMsg(
        `Transportation charges saved.${
          res.refreshedInvoicesCount ? ` Refreshed ${res.refreshedInvoicesCount} unpaid/partial invoice(s).` : ''
        }`
      );
      loadData();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to save transportation charges.');
    } finally {
      setSaving(false);
    }
  };

  const handleStudentChange = async (studentId, nextOpt) => {
    setMsg('');
    setErr('');
    try {
      await api.put(`/finance/transportation/students/${studentId}`, {
        transportationOption: nextOpt,
        sessionId: periods.sessionId,
        termId: periods.termId,
        refreshInvoice: true,
      });
      setMsg(`Updated student transportation to ${formatTransport(nextOpt)}.`);
      loadData();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to update student transportation.');
    }
  };

  const summary = data?.summary || {};
  const list = data?.grouped?.[activeTab] || [];

  return (
    <PortalLayout title="Transportation Management" breadcrumb="School Management / Transportation">
      <div className="space-y-6">
        <FinancePeriodBar
          sessions={periods.sessions}
          terms={periods.terms}
          sessionId={periods.sessionId}
          termId={periods.termId}
          onSessionChange={periods.setSessionId}
          onTermChange={periods.setTermId}
        />

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">No Transport</p>
            <p className="font-mono text-2xl font-bold text-slate-900 mt-2">{summary.noneCount || 0}</p>
            <p className="text-xs text-slate-500 mt-1">Students · ₦0.00</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">One-way Subscribers</p>
            <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-2">{summary.oneWayCount || 0}</p>
            <p className="text-xs font-mono text-slate-600 mt-1">
              Est. {formatNaira(summary.expectedOneWayRevenue)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Two-way Subscribers</p>
            <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-2">{summary.twoWayCount || 0}</p>
            <p className="text-xs font-mono text-slate-600 mt-1">
              Est. {formatNaira(summary.expectedTwoWayRevenue)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Total Expected Transport</p>
            <p className="font-mono text-xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {formatNaira(summary.totalExpectedTransportRevenue)}
            </p>
            <p className="text-xs text-slate-500 mt-1">Selected session/term</p>
          </div>
        </section>

        <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Termly Transportation Charges</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">One-way Charge (₦)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.oneWayAmount}
                onChange={(e) => setForm({ ...form, oneWayAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Two-way Charge (₦)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.twoWayAmount}
                onChange={(e) => setForm({ ...form, twoWayAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Route / Service Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="School shuttle routes & notes"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.refreshUnpaidInvoices}
                onChange={(e) => setForm({ ...form, refreshUnpaidInvoices: e.target.checked })}
              />
              Recalculate transportation line on draft/unpaid/partial invoices for this term
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Transportation Rates'}
            </button>
          </div>
        </form>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-bold text-slate-900">Students by Transportation Option</h2>
            <div className="inline-flex gap-1 p-1 bg-[#F3F8F4] border border-slate-200 rounded-md">
              {[
                { key: 'two_way', label: `Two-way (${summary.twoWayCount || 0})` },
                { key: 'one_way', label: `One-way (${summary.oneWayCount || 0})` },
                { key: 'none', label: `No Transport (${summary.noneCount || 0})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded ${
                    activeTab === t.key ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading students...</div>
          ) : list.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No students currently assigned to {formatTransport(activeTab)}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Admission No.</th>
                    <th className="py-3 px-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Class</th>
                    <th className="py-3 px-4 font-semibold text-right">Applicable Charge</th>
                    <th className="py-3 px-6 font-semibold text-right">Change Option</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {list.map((s) => (
                    <tr key={s._id}>
                      <td className="py-3 px-6 font-mono text-xs text-slate-600">{s.studentId}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{s.fullName}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {s.classId?.name} {s.armId?.name || ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#0A5C36]">
                        {formatNaira(s.transportCharge)}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <select
                          value={s.transportationOption}
                          onChange={(e) => handleStudentChange(s._id, e.target.value)}
                          className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
                        >
                          <option value="none">No Transport</option>
                          <option value="one_way">One-way</option>
                          <option value="two_way">Two-way</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
}
