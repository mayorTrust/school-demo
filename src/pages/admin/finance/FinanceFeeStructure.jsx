import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Edit2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import PopupSelect from '../../../components/PopupSelect.jsx';
import StudentSearchSelect from '../../../components/StudentSearchSelect.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import {
  enrollmentTypeBadge,
  formatEnrollmentType,
  formatNaira,
  getDefaultFeeItems,
  normalizeEnrollmentType,
} from '../../../utils/financeHelpers.js';

const ADJ_TYPES = [
  { value: 'discount', label: 'Discount' },
  { value: 'exemption', label: 'Exemption' },
  { value: 'additional_charge', label: 'Additional Charge' },
];

const ADJ_SCOPES = [
  { value: 'total', label: 'Applies to Total' },
  { value: 'tuition', label: 'Tuition Only' },
  { value: 'transportation', label: 'Transport Only' },
];

const ADJ_AMOUNT_TYPES = [
  { value: 'fixed', label: 'Fixed (₦)' },
  { value: 'percentage', label: 'Percentage (%)' },
];

export default function FinanceFeeStructure() {
  const periods = useFinancePeriods();
  const [classFilter, setClassFilter] = useState('');
  const [activeStudentType, setActiveStudentType] = useState('preexisting');
  const cacheKey = `fees:${periods.sessionId || 'cur'}:${periods.termId || 'cur'}:${classFilter}`;
  const initial = periods.getCached(cacheKey);

  const [structures, setStructures] = useState(() => initial?.structures || []);
  const [adjustments, setAdjustments] = useState(() => initial?.adjustments || []);
  const [loading, setLoading] = useState(() => !initial);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const reqIdRef = useRef(0);

  const [editingId, setEditingId] = useState(null);
  const [editingStatus, setEditingStatus] = useState(null);
  const [form, setForm] = useState(() => ({
    classId: '',
    studentType: 'preexisting',
    title: '',
    dueDate: '',
    notes: '',
    activateNow: false,
    refreshUnpaidInvoices: true,
    items: getDefaultFeeItems('preexisting'),
  }));

  const [adjForm, setAdjForm] = useState({
    studentId: '',
    type: 'discount',
    label: '',
    appliesTo: 'total',
    amountType: 'fixed',
    amount: '',
    reason: '',
  });

  useEffect(() => {
    if (periods.classes[0] && !form.classId) {
      setForm((p) => ({ ...p, classId: String(periods.classes[0]._id) }));
    }
  }, [periods.classes, form.classId]);

  useEffect(() => {
    if (periods.students[0] && !adjForm.studentId) {
      setAdjForm((p) => ({ ...p, studentId: String(periods.students[0]._id) }));
    }
  }, [periods.students, adjForm.studentId]);

  const loadData = useCallback(
    async ({ force = false } = {}) => {
      if (!periods.ready) return;
      const reqId = ++reqIdRef.current;
      const cached = !force ? periods.getCached(cacheKey) : null;
      if (cached) {
        setStructures(cached.structures || []);
        setAdjustments(cached.adjustments || []);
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

        const [fsRes, adjRes] = await Promise.all([
          api.get(`/finance/fee-structures?${params.toString()}`),
          api.get(`/finance/adjustments?${params.toString()}`),
        ]);
        if (reqId !== reqIdRef.current) return;
        const payload = {
          structures: (fsRes.data || []).map((fs) => ({
            ...fs,
            studentType: normalizeEnrollmentType(fs.studentType),
          })),
          adjustments: adjRes.data || [],
        };
        setStructures(payload.structures);
        setAdjustments(payload.adjustments);
        periods.setCached(cacheKey, payload);
      } catch (e) {
        if (reqId !== reqIdRef.current) return;
        setErr(e.response?.data?.error || 'Unable to load fee structures and adjustments.');
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [periods.ready, periods.sessionId, periods.termId, periods.dataVersion, classFilter, cacheKey]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const switchStudentTypeTab = (nextType) => {
    setActiveStudentType(nextType);
    if (!editingId) {
      setForm((p) => ({
        ...p,
        studentType: nextType,
        title: '',
        items: getDefaultFeeItems(nextType),
      }));
    }
  };

  const totalAmount = useMemo(
    () => form.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [form.items]
  );

  const preexistingStructures = useMemo(
    () => structures.filter((fs) => normalizeEnrollmentType(fs.studentType) === 'preexisting'),
    [structures]
  );

  const newlyEnrolledStructures = useMemo(
    () => structures.filter((fs) => normalizeEnrollmentType(fs.studentType) === 'newly_enrolled'),
    [structures]
  );

  const visibleStructures =
    activeStudentType === 'newly_enrolled' ? newlyEnrolledStructures : preexistingStructures;

  const activePreexistingTotal = useMemo(
    () =>
      preexistingStructures
        .filter((fs) => fs.status === 'active')
        .reduce((s, fs) => s + Number(fs.subtotal || 0), 0),
    [preexistingStructures]
  );

  const activeNewlyEnrolledTotal = useMemo(
    () =>
      newlyEnrolledStructures
        .filter((fs) => fs.status === 'active')
        .reduce((s, fs) => s + Number(fs.subtotal || 0), 0),
    [newlyEnrolledStructures]
  );

  const classOptions = periods.classes.map((c) => ({ value: String(c._id), label: c.name }));

  const updateItem = (idx, field, val) => {
    setForm((p) => {
      const next = [...p.items];
      next[idx] = { ...next[idx], [field]: val };
      return { ...p, items: next };
    });
  };

  const resetEditor = (type = activeStudentType) => {
    setEditingId(null);
    setEditingStatus(null);
    setForm((p) => ({
      ...p,
      studentType: type,
      title: '',
      dueDate: '',
      notes: '',
      activateNow: false,
      refreshUnpaidInvoices: true,
      items: getDefaultFeeItems(type),
    }));
  };

  const handleSaveStructure = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const payload = {
        classId: form.classId,
        studentType: form.studentType,
        title: form.title,
        dueDate: form.dueDate,
        notes: form.notes,
        activateNow: form.activateNow,
        refreshUnpaidInvoices: form.refreshUnpaidInvoices,
        sessionId: periods.sessionId,
        termId: periods.termId,
        items: form.items.map((i) => ({
          ...(i.id ? { id: i.id } : {}),
          name: i.name,
          amount: Number(i.amount || 0),
        })),
      };
      if (editingId) {
        const { data } = await api.put(`/finance/fee-structures/${editingId}`, payload);
        setMsg(
          `Fee structure updated.${
            data?.refreshedInvoicesCount
              ? ` Recalculated ${data.refreshedInvoicesCount} unpaid/partial invoice(s).`
              : ''
          }`
        );
      } else {
        const { data } = await api.post('/finance/fee-structures', payload);
        setMsg(
          form.activateNow
            ? `${formatEnrollmentType(form.studentType)} fee structure activated and ${
                data.generatedInvoicesCount || 0
              } student invoice(s) generated.`
            : `${formatEnrollmentType(form.studentType)} draft fee structure saved.`
        );
      }
      resetEditor(activeStudentType);
      periods.invalidateFinance();
      loadData({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to save fee structure.');
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (fs) => {
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const { data } = await api.post(`/finance/fee-structures/${fs._id}/activate`, {
        issueNow: true,
        refreshExistingInvoices: false,
      });
      setMsg(`Activated "${fs.title}". ${data.invoicesCount || 0} matching student invoice(s) ready/issued.`);
      periods.invalidateFinance();
      loadData({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to activate fee structure.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStructure = async (fs) => {
    setMsg('');
    setErr('');
    try {
      const { data } = await api.delete(`/finance/fee-structures/${fs._id}`);
      setMsg(data?.message || 'Fee structure removed.');
      if (editingId === fs._id) resetEditor(activeStudentType);
      periods.invalidateFinance();
      loadData({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to remove fee structure.');
    }
  };

  const handleCreateAdjustment = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      await api.post('/finance/adjustments', {
        ...adjForm,
        sessionId: periods.sessionId,
        termId: periods.termId,
        amount: Number(adjForm.amount || 0),
        refreshInvoice: true,
      });
      setAdjForm((p) => ({ ...p, label: '', amount: '', reason: '' }));
      setMsg('Approved student fee adjustment saved and reflected on unpaid invoices.');
      periods.invalidateFinance();
      loadData({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to save adjustment.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeAdjustment = async (id) => {
    try {
      await api.put(`/finance/adjustments/${id}/revoke`, { reason: 'Revoked by admin' });
      setMsg('Adjustment revoked.');
      periods.invalidateFinance();
      loadData({ force: true });
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to revoke adjustment.');
    }
  };

  return (
    <PortalLayout title="Fee Structure & Adjustments" breadcrumb="School Management / Fee Structure">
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
          showReset={Boolean(classFilter)}
          onResetFilters={() => setClassFilter('')}
          onRefresh={() => loadData({ force: true })}
          refreshing={refreshing}
        />

        {/* Student Category Fee Schedule Tabs */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => switchStudentTypeTab('preexisting')}
            className={`text-left p-5 rounded-lg border transition-all ${
              activeStudentType === 'preexisting'
                ? 'bg-white border-[#0A5C36] ring-2 ring-[#0A5C36]/15 shadow-sm'
                : 'bg-white/80 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#0A5C36]">
                Preexisting Students Fee Schedule
              </span>
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                {preexistingStructures.length} schedule{preexistingStructures.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Defaults: <strong>Exam Fees</strong>, <strong>CA Fee</strong>, <strong>Tuition Fees</strong> — add or remove any fee anytime.
            </p>
            <p className="font-mono text-sm font-bold text-slate-900 mt-2">
              Active Schedules Total: <span className="text-[#0A5C36]">{formatNaira(activePreexistingTotal)}</span>
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchStudentTypeTab('newly_enrolled')}
            className={`text-left p-5 rounded-lg border transition-all ${
              activeStudentType === 'newly_enrolled'
                ? 'bg-white border-[#B68D40] ring-2 ring-[#B68D40]/20 shadow-sm'
                : 'bg-white/80 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#8A651D]">
                Newly Enrolled Students Fee Schedule
              </span>
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200">
                {newlyEnrolledStructures.length} schedule{newlyEnrolledStructures.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Defaults: <strong>Uniform Fee</strong>, <strong>Textbooks Fee</strong>, <strong>Notebooks Fee</strong>, <strong>Registration Levy</strong>, <strong>Tuition Fee</strong> — fully dynamic.
            </p>
            <p className="font-mono text-sm font-bold text-slate-900 mt-2">
              Active Schedules Total: <span className="text-[#0A5C36]">{formatNaira(activeNewlyEnrolledTotal)}</span>
            </p>
          </button>
        </section>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {/* Create / Edit Dynamic Class Fee Structure */}
        <form onSubmit={handleSaveStructure} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
                  {editingId
                    ? `Edit ${formatEnrollmentType(form.studentType)} Fee Structure`
                    : `Configure ${formatEnrollmentType(form.studentType)} Fee Structure`}
                </h2>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${enrollmentTypeBadge(
                    form.studentType
                  )}`}
                >
                  {formatEnrollmentType(form.studentType)}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Add, rename, adjust, or remove any fee below. Transportation charges are managed separately under Transportation.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => resetEditor(activeStudentType)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
              <PopupSelect
                ariaLabel="Fee structure class"
                disabled={Boolean(editingId)}
                options={classOptions}
                value={form.classId}
                placeholder="Select class"
                onChange={(val) => setForm({ ...form, classId: val })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Schedule Title (Optional)</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={
                  form.studentType === 'newly_enrolled'
                    ? 'e.g. JSS 1 First Term Newly Enrolled Fees'
                    : 'e.g. SSS 2 First Term Preexisting Fees'
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Fee Breakdown ({form.items.length} fee{form.items.length === 1 ? '' : 's'})
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({ ...p, items: getDefaultFeeItems(p.studentType) }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({ ...p, items: [...p.items, { name: '', amount: '' }] }))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[#F3F8F4] border border-[#0A5C36]/30 text-[#0A5C36] rounded hover:bg-emerald-50"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Fee
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md overflow-hidden">
              <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-[#F3F8F4] border-b border-slate-200 text-xs font-semibold text-slate-600">
                <span className="col-span-7 sm:col-span-7">Fee Name</span>
                <span className="col-span-4 sm:col-span-4 text-right">Amount (₦)</span>
                <span className="col-span-1 text-right">Remove</span>
              </div>
              <div className="divide-y divide-slate-200">
                {form.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2.5">
                    <input
                      type="text"
                      required
                      value={item.name}
                      onChange={(e) => updateItem(idx, 'name', e.target.value)}
                      placeholder="Enter fee name (e.g. Tuition Fee)"
                      className="col-span-7 px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                    <input
                      type="number"
                      required
                      min={0}
                      step="0.01"
                      value={item.amount}
                      onChange={(e) => updateItem(idx, 'amount', e.target.value)}
                      placeholder="0.00"
                      className="col-span-4 px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md"
                    />
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={form.items.length <= 1}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            items: p.items.filter((_, i) => i !== idx),
                          }))
                        }
                        title={form.items.length <= 1 ? 'At least one fee is required' : 'Remove fee'}
                        className="p-2 text-slate-400 hover:text-rose-700 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-[#F3F8F4] border-t border-slate-200 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">
                  Total ({formatEnrollmentType(form.studentType)} Fees)
                </span>
                <span className="font-mono text-lg font-bold text-[#0A5C36] tabular-nums">
                  {formatNaira(totalAmount)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              {!editingId ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.activateNow}
                    onChange={(e) => setForm({ ...form, activateNow: e.target.checked })}
                  />
                  Activate immediately and generate term invoices for {formatEnrollmentType(form.studentType).toLowerCase()} students in this class
                </label>
              ) : editingStatus === 'active' ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.refreshUnpaidInvoices}
                    onChange={(e) => setForm({ ...form, refreshUnpaidInvoices: e.target.checked })}
                  />
                  Recalculate draft/unpaid/partial invoices for matching students in this class
                </label>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
            >
              {busy ? 'Saving...' : editingId ? 'Update Fee Structure' : 'Save Fee Structure'}
            </button>
          </div>
        </form>

        {/* Configured Fee Structures for Selected Student Type */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-slate-900">
                Configured {formatEnrollmentType(activeStudentType)} Fee Structures
              </h2>
              <p className="text-xs text-slate-500">
                Edit any schedule to add or remove fees. Previous versions are preserved automatically when replaced.
              </p>
            </div>
            <div className="inline-flex gap-1 p-1 bg-[#F3F8F4] border border-slate-200 rounded-md">
              <button
                type="button"
                onClick={() => switchStudentTypeTab('preexisting')}
                className={`px-3 py-1 text-xs font-semibold rounded ${
                  activeStudentType === 'preexisting' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Preexisting ({preexistingStructures.length})
              </button>
              <button
                type="button"
                onClick={() => switchStudentTypeTab('newly_enrolled')}
                className={`px-3 py-1 text-xs font-semibold rounded ${
                  activeStudentType === 'newly_enrolled' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Newly Enrolled ({newlyEnrolledStructures.length})
              </button>
            </div>
          </div>

          {loading && visibleStructures.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading fee structures...</div>
          ) : visibleStructures.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No {formatEnrollmentType(activeStudentType).toLowerCase()} fee structures configured for this session and term yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleStructures.map((fs) => (
                <div key={fs._id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-900">{fs.title}</h3>
                        <span className="font-mono text-xs text-slate-500">v{fs.version}</span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${enrollmentTypeBadge(
                            fs.studentType
                          )}`}
                        >
                          {formatEnrollmentType(fs.studentType)}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border capitalize ${
                            fs.status === 'active'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : fs.status === 'archived'
                              ? 'bg-slate-100 text-slate-600 border-slate-300'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {fs.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Class: <strong>{fs.classId?.name}</strong> · {fs.sessionId?.name} · {fs.termId?.name}
                        {fs.dueDate ? ` · Due ${fs.dueDate}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-right mr-2">
                        <span className="block text-[10px] uppercase tracking-wide text-slate-500">Total</span>
                        <span className="font-mono text-base font-bold text-[#0A5C36] tabular-nums">
                          {formatNaira(fs.subtotal)}
                        </span>
                      </div>
                      {fs.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => {
                            const st = normalizeEnrollmentType(fs.studentType);
                            setActiveStudentType(st);
                            setEditingId(fs._id);
                            setEditingStatus(fs.status);
                            setForm({
                              classId: String(fs.classId?._id || fs.classId),
                              studentType: st,
                              title: fs.title,
                              dueDate: fs.dueDate || '',
                              notes: fs.notes || '',
                              activateNow: false,
                              refreshUnpaidInvoices: true,
                              items: (fs.items || []).map((i) => ({
                                id: i.id,
                                name: i.name || i.description || '',
                                amount: i.amount ?? '',
                              })),
                            });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit Fees
                        </button>
                      )}
                      {fs.status === 'draft' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleActivate(fs)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0A5C36] text-white rounded hover:bg-[#0E7344]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Activate &amp; Bill Class
                        </button>
                      )}
                      {fs.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteStructure(fs)}
                          className="p-1.5 text-slate-400 hover:text-rose-700"
                          title={fs.status === 'draft' ? 'Delete draft' : 'Remove / archive fee structure'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {(fs.items || []).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="px-3 py-2 bg-[#F3F8F4] border border-slate-200 rounded flex justify-between gap-2"
                      >
                        <span className="text-slate-700 truncate">{item.name}</span>
                        <span className="font-mono font-semibold text-slate-900 shrink-0 tabular-nums">
                          {formatNaira(item.amount)}
                        </span>
                      </div>
                    ))}
                    <div className="px-3 py-2 bg-[#0A5C36]/10 border border-[#0A5C36]/25 rounded flex justify-between gap-2 font-semibold">
                      <span className="text-[#0A5C36]">Total Everything</span>
                      <span className="font-mono font-bold text-[#0A5C36] shrink-0 tabular-nums">
                        {formatNaira(fs.subtotal)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Individual Student Discounts, Exemptions & Additional Charges */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
              Individual Student Discounts, Exemptions &amp; Additional Charges
            </h2>
            <p className="text-xs text-slate-500">
              Approved adjustments apply automatically when generating or refreshing student invoices for the selected term.
            </p>
          </div>

          <form onSubmit={handleCreateAdjustment} className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <StudentSearchSelect
              students={periods.students}
              value={adjForm.studentId}
              required
              onChange={(studentId) => setAdjForm({ ...adjForm, studentId })}
              placeholder="Search student by name or class..."
              className="sm:col-span-2"
            />
            <PopupSelect
              ariaLabel="Adjustment type"
              options={ADJ_TYPES}
              value={adjForm.type}
              onChange={(val) => setAdjForm({ ...adjForm, type: val })}
            />
            <PopupSelect
              ariaLabel="Adjustment scope"
              options={ADJ_SCOPES}
              value={adjForm.appliesTo}
              onChange={(val) => setAdjForm({ ...adjForm, appliesTo: val })}
            />
            <PopupSelect
              ariaLabel="Adjustment amount type"
              options={ADJ_AMOUNT_TYPES}
              value={adjForm.amountType}
              onChange={(val) => setAdjForm({ ...adjForm, amountType: val })}
            />
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={adjForm.amount}
              onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })}
              placeholder={adjForm.amountType === 'percentage' ? 'e.g. 10' : 'Amount (₦)'}
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
            <input
              type="text"
              required
              value={adjForm.label}
              onChange={(e) => setAdjForm({ ...adjForm, label: e.target.value })}
              placeholder="Label (e.g. Sibling Discount)"
              className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={adjForm.reason}
              onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
              placeholder="Approval reason / note"
              className="sm:col-span-3 px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
            >
              Apply Adjustment
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold">Type &amp; Label</th>
                  <th className="py-2.5 px-4 font-semibold">Scope</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Value</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {adjustments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-sm text-slate-500">
                      No individual adjustments recorded for this term.
                    </td>
                  </tr>
                ) : (
                  adjustments.map((adj) => (
                    <tr key={adj._id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {adj.studentId?.fullName || 'Student'}
                        <span className="block font-mono text-xs text-slate-500">{adj.studentId?.studentId}</span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="capitalize font-semibold text-slate-800">{String(adj.type).replace('_', ' ')}</span>
                        <span className="block text-xs text-slate-500">{adj.label}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs capitalize text-slate-600">{adj.appliesTo}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold">
                        {adj.amountType === 'percentage' ? `${adj.amount}%` : formatNaira(adj.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-xs capitalize font-semibold">
                        <span className={adj.status === 'approved' ? 'text-emerald-700' : 'text-slate-400'}>
                          {adj.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {adj.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeAdjustment(adj._id)}
                            className="text-xs font-semibold text-rose-700 hover:underline"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PortalLayout>
  );
}
