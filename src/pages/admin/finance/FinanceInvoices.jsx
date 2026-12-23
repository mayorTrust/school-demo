import { useCallback, useEffect, useRef, useState } from 'react';
import { Edit2, Eye, Plus, Search, Send, Trash2 } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import InvoiceDocument from '../../../components/InvoiceDocument.jsx';
import PopupSelect from '../../../components/PopupSelect.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import {
  enrollmentTypeBadge,
  formatEnrollmentType,
  formatNaira,
  formatTransport,
  invoiceStatusBadge,
  invoiceStatusLabel,
} from '../../../utils/financeHelpers.js';

const INVOICE_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'issued', label: 'Issued / Unpaid' },
  { value: 'partial', label: 'Partially Paid' },
  { value: 'paid', label: 'Paid in Full' },
];

export default function FinanceInvoices() {
  const periods = useFinancePeriods();
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const cacheKey = `invoices:${periods.sessionId || 'cur'}:${periods.termId || 'cur'}:${classFilter}:${statusFilter}:${search.trim()}`;
  const initial = periods.getCached(cacheKey);

  const [invoices, setInvoices] = useState(() => initial?.invoices || []);
  const [schoolConfig, setSchoolConfig] = useState(() => initial?.schoolConfig || null);
  const [loading, setLoading] = useState(() => !initial);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const reqIdRef = useRef(0);

  const [genClassId, setGenClassId] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [editingInv, setEditingInv] = useState(null);

  useEffect(() => {
    if (periods.classes[0] && !genClassId) {
      setGenClassId(String(periods.classes[0]._id));
    }
  }, [periods.classes, genClassId]);

  const loadInvoices = useCallback(
    async ({ force = false } = {}) => {
      if (!periods.ready) return;
      const reqId = ++reqIdRef.current;
      const cached = !force ? periods.getCached(cacheKey) : null;
      if (cached) {
        setInvoices(cached.invoices || []);
        setSchoolConfig(cached.schoolConfig || null);
        setLoading(false);
        setRefreshing(true);
      } else {
        setRefreshing(true);
      }
      setErr('');

      try {
        const params = new URLSearchParams();
        if (periods.sessionId) params.set('sessionId', periods.sessionId);
        if (periods.termId) params.set('termId', periods.termId);
        if (classFilter) params.set('classId', classFilter);
        if (statusFilter) params.set('status', statusFilter);
        if (search.trim()) params.set('search', search.trim());

        const { data } = await api.get(`/finance/invoices?${params.toString()}`);
        if (reqId !== reqIdRef.current) return;
        const payload = {
          invoices: data.invoices || [],
          schoolConfig: data.schoolConfig || null,
        };
        setInvoices(payload.invoices);
        setSchoolConfig(payload.schoolConfig);
        periods.setCached(cacheKey, payload);
      } catch (e) {
        if (reqId !== reqIdRef.current) return;
        setErr(e.response?.data?.error || 'Unable to load invoices.');
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [periods.ready, periods.sessionId, periods.termId, periods.dataVersion, classFilter, statusFilter, search, cacheKey]
  );

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const handleGenerate = async (issueNow) => {
    if (!genClassId) return;
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const { data } = await api.post('/finance/invoices/generate', {
        classId: genClassId,
        sessionId: periods.sessionId,
        termId: periods.termId,
        issueNow,
        refreshExisting: false,
      });
      setMsg(
        issueNow
          ? `Generated and issued ${data.count} invoice(s).`
          : `Compiled ${data.count} draft invoice(s) for review.`
      );
      periods.invalidateFinance();
      loadInvoices({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to generate invoices.');
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async (id) => {
    try {
      const { data } = await api.get(`/finance/invoices/${id}`);
      setPreviewData(data);
      setEditingInv(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to load invoice details.');
    }
  };

  const handleIssueOne = async (inv) => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      await api.post(`/finance/invoices/${inv._id}/issue`);
      setMsg(`Invoice ${inv.invoiceNumber} issued and student notified.`);
      periods.invalidateFinance();
      loadInvoices({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to issue invoice.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingInv) return;
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      await api.put(`/finance/invoices/${editingInv._id}`, {
        dueDate: editingInv.dueDate,
        notes: editingInv.notes,
        transportationAmount: Number(editingInv.transportationAmount || 0),
        lineItems: editingInv.lineItems.map((i) => ({ ...i, amount: Number(i.amount || 0) })),
      });
      setMsg(`Invoice ${editingInv.invoiceNumber} updated.`);
      setEditingInv(null);
      periods.invalidateFinance();
      loadInvoices({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to update invoice.');
    } finally {
      setBusy(false);
    }
  };

  const classOptions = periods.classes.map((c) => ({ value: String(c._id), label: c.name }));
  const hasFilters = Boolean(classFilter || statusFilter || search.trim());

  return (
    <PortalLayout title="Student Fee Invoices" breadcrumb="School Management / Invoices">
      <div className="space-y-6">
        <FinancePeriodBar
          sessions={periods.sessions}
          terms={periods.terms}
          classes={periods.classes}
          sessionId={periods.sessionId}
          termId={periods.termId}
          classId={classFilter}
          onSessionChange={periods.setSessionId}
          onTermChange={periods.setTermId}
          onClassChange={setClassFilter}
          showClass
          showReset={hasFilters}
          onResetFilters={() => {
            setClassFilter('');
            setStatusFilter('');
            setSearch('');
          }}
          onRefresh={() => loadInvoices({ force: true })}
          refreshing={refreshing}
        >
          <div className="w-full sm:w-auto sm:min-w-[170px] flex-1 sm:flex-initial">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Status</label>
            <PopupSelect
              ariaLabel="Filter by invoice status"
              options={INVOICE_STATUS_OPTIONS}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
          <div className="w-full sm:w-auto sm:min-w-[205px] flex-1 sm:flex-initial">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Search Invoice</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Invoice no. or student..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md min-h-[38px]"
              />
            </div>
          </div>
        </FinancePeriodBar>

        {/* Generate Class Invoices Toolbar */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-base font-bold text-[#0A5C36]">Generate Class Term Invoices</h2>
            <p className="text-xs text-slate-500">
              Uses the active fee structure for the selected class, each student’s transportation option, and approved adjustments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-44">
              <PopupSelect
                ariaLabel="Target class for invoice generation"
                options={classOptions}
                value={genClassId}
                placeholder="Select class"
                onChange={setGenClassId}
              />
            </div>
            <button
              type="button"
              disabled={busy || !genClassId}
              onClick={() => handleGenerate(false)}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 disabled:opacity-50"
            >
              Generate Drafts
            </button>
            <button
              type="button"
              disabled={busy || !genClassId}
              onClick={() => handleGenerate(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Generate &amp; Issue
            </button>
          </div>
        </section>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {previewData && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">
                INVOICE PREVIEW — {previewData.invoice.invoiceNumber}
              </p>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Close Preview
              </button>
            </div>
            <InvoiceDocument
              invoice={previewData.invoice}
              schoolConfig={previewData.schoolConfig || schoolConfig}
              payments={previewData.payments || []}
            />
          </div>
        )}

        {editingInv && (
          <form onSubmit={handleSaveEdit} className="bg-white border border-[#0A5C36] rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
                Review &amp; Adjust Invoice — {editingInv.invoiceNumber} ({editingInv.snapshotStudentName})
              </h2>
              <button
                type="button"
                onClick={() => setEditingInv(null)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Cancel
              </button>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-700">Line Items</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditingInv((p) => ({
                      ...p,
                      lineItems: [...p.lineItems, { description: '', category: 'custom', amount: 0 }],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-slate-300 rounded"
                >
                  <Plus className="w-3 h-3" /> Add Item
                </button>
              </div>
              {editingInv.lineItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    required
                    value={item.description}
                    placeholder="Fee name"
                    onChange={(e) => {
                      const next = [...editingInv.lineItems];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setEditingInv({ ...editingInv, lineItems: next });
                    }}
                    className="sm:col-span-8 px-3 py-1.5 text-sm border border-slate-300 rounded"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.amount}
                    placeholder="Amount (₦)"
                    onChange={(e) => {
                      const next = [...editingInv.lineItems];
                      next[idx] = { ...next[idx], amount: e.target.value };
                      setEditingInv({ ...editingInv, lineItems: next });
                    }}
                    className="sm:col-span-3 px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditingInv({
                        ...editingInv,
                        lineItems: editingInv.lineItems.filter((_, i) => i !== idx),
                      })
                    }
                    title="Remove fee"
                    className="sm:col-span-1 text-slate-400 hover:text-rose-700 flex justify-center items-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Transportation Charge (₦)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingInv.transportationAmount}
                  onChange={(e) => setEditingInv({ ...editingInv, transportationAmount: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
                <input
                  type="date"
                  value={editingInv.dueDate || ''}
                  onChange={(e) => setEditingInv({ ...editingInv, dueDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Notes</label>
                <input
                  type="text"
                  value={editingInv.notes || ''}
                  onChange={(e) => setEditingInv({ ...editingInv, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded"
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md">
              Save Invoice Adjustments
            </button>
          </form>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Invoice Ref</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Class &amp; Transport</th>
                  <th className="py-3 px-4 font-semibold text-right">Expected</th>
                  <th className="py-3 px-4 font-semibold text-right">Paid</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading && invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-sm text-slate-500">Loading invoices...</td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-sm text-slate-500">
                      No invoices found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv._id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">{inv.invoiceNumber}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{inv.snapshotStudentName}</span>
                          {inv.studentType && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${enrollmentTypeBadge(
                                inv.studentType
                              )}`}
                            >
                              {formatEnrollmentType(inv.studentType)}
                            </span>
                          )}
                        </div>
                        <span className="block font-mono text-xs text-slate-500">{inv.snapshotStudentId}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {inv.snapshotClassName}
                        <span className="block text-slate-500">{formatTransport(inv.transportationOption)}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(inv.totalExpected)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A5C36]">
                        {formatNaira(inv.amountPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatNaira(inv.balance)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${invoiceStatusBadge(inv.status)}`}>
                          {invoiceStatusLabel(inv.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handlePreview(inv._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                        {inv.status !== 'void' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewData(null);
                              setEditingInv({
                                ...inv,
                                lineItems: (inv.lineItems || []).map((i) => ({ ...i })),
                              });
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Adjust
                          </button>
                        )}
                        {inv.status === 'draft' && (
                          <button
                            type="button"
                            onClick={() => handleIssueOne(inv)}
                            className="px-2.5 py-1 text-xs font-semibold bg-[#0A5C36] text-white rounded"
                          >
                            Issue
                          </button>
                        )}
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
