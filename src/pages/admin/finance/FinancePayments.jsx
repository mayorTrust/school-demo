import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RotateCcw, Search, Receipt as ReceiptIcon } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import ReceiptDocument from '../../../components/ReceiptDocument.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import { formatNaira, formatPaymentMethod } from '../../../utils/financeHelpers.js';

const PURPOSE_PRESETS = [
  { label: 'School Fees', category: 'school_fees' },
  { label: 'Transportation', category: 'transportation' },
  { label: 'Books & Materials', category: 'books' },
  { label: 'Custom Payment Purpose', category: 'custom' },
];

export default function FinancePayments() {
  const periods = useFinancePeriods();
  const [searchParams] = useSearchParams();
  const preselectedStudent = searchParams.get('studentId') || '';

  const [students, setStudents] = useState([]);
  const [studentInvoices, setStudentInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [classFilter, setClassFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState('');

  const [form, setForm] = useState({
    studentId: preselectedStudent,
    purposeCategory: 'school_fees',
    purpose: 'School Fees',
    invoiceId: '',
    amount: '',
    paymentMethod: 'bank_transfer',
    transactionReference: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    description: '',
    idempotencyKey: '',
  });

  const [previewReceipt, setPreviewReceipt] = useState(null);
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState('');

  const loadPayments = useCallback(async () => {
    if (!periods.ready) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (periods.sessionId) params.set('sessionId', periods.sessionId);
      if (periods.termId) params.set('termId', periods.termId);
      if (classFilter) params.set('classId', classFilter);
      if (methodFilter) params.set('paymentMethod', methodFilter);
      if (search.trim()) params.set('search', search.trim());

      const [stuRes, payRes] = await Promise.all([
        api.get('/students?status=active'),
        api.get(`/finance/payments?${params.toString()}`),
      ]);
      setStudents(stuRes.data || []);
      setPayments(payRes.data || []);
      if (stuRes.data?.[0]) {
        setForm((p) => (p.studentId ? p : { ...p, studentId: preselectedStudent || String(stuRes.data[0]._id) }));
      }
    } finally {
      setLoading(false);
    }
  }, [periods.ready, periods.sessionId, periods.termId, classFilter, methodFilter, search]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (!form.studentId) {
      setStudentInvoices([]);
      return;
    }
    const params = new URLSearchParams({ studentId: form.studentId });
    if (periods.sessionId) params.set('sessionId', periods.sessionId);
    if (periods.termId) params.set('termId', periods.termId);
    api.get(`/finance/invoices?${params.toString()}`).then((res) => {
      const list = (res.data.invoices || []).filter((i) => i.status !== 'void');
      setStudentInvoices(list);
      const openInv = list.find((i) => Number(i.balance || 0) > 0);
      setForm((p) => ({
        ...p,
        invoiceId: openInv && p.purposeCategory === 'school_fees' ? String(openInv._id) : '',
      }));
    });
  }, [form.studentId, periods.sessionId, periods.termId]);

  const selectedInvoice = studentInvoices.find((i) => String(i._id) === String(form.invoiceId));

  const submitPayment = async (confirmDuplicate = false) => {
    setBusy(true);
    setMsg('');
    setErr('');
    setDuplicateWarning('');
    const idemKey =
      form.idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    if (!form.idempotencyKey) {
      setForm((p) => ({ ...p, idempotencyKey: idemKey }));
    }
    try {
      const { data } = await api.post('/finance/payments', {
        studentId: form.studentId,
        invoiceId: form.invoiceId || null,
        sessionId: periods.sessionId,
        termId: periods.termId,
        purpose: form.purpose,
        purposeCategory: form.purposeCategory,
        amount: Number(form.amount),
        paymentMethod: form.paymentMethod,
        transactionReference: form.transactionReference,
        paymentDate: form.paymentDate,
        description: form.description,
        idempotencyKey: confirmDuplicate ? `${idemKey}-confirmed` : idemKey,
        confirmDuplicate,
      });
      setForm((p) => ({
        ...p,
        amount: '',
        transactionReference: '',
        description: '',
        idempotencyKey: '',
      }));
      setMsg(
        `Payment ${data.payment.paymentReference} recorded and receipt ${data.receipt.receiptNumber} generated automatically.`
      );
      setPreviewReceipt(data.receipt);
      loadPayments();
      if (form.studentId) {
        const res = await api.get(`/finance/invoices?studentId=${form.studentId}&sessionId=${periods.sessionId}&termId=${periods.termId}`);
        setStudentInvoices((res.data.invoices || []).filter((i) => i.status !== 'void'));
      }
    } catch (e) {
      if (e.response?.data?.code === 'POTENTIAL_DUPLICATE') {
        setDuplicateWarning(e.response.data.error);
      } else {
        setErr(e.response?.data?.error || 'Unable to record payment.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenReceipt = async (receiptId) => {
    const { data } = await api.get(`/finance/receipts/${receiptId}`);
    setPreviewReceipt(data);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmReverse = async (e) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      const { data } = await api.post(`/finance/payments/${reverseTarget._id}/reverse`, {
        reason: reverseReason,
      });
      setMsg(`Payment ${reverseTarget.paymentReference} reversed via ${data.reversal.paymentReference}. Original record preserved.`);
      setReverseTarget(null);
      setReverseReason('');
      loadPayments();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to reverse payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalLayout title="Record & Manage Payments" breadcrumb="School Management / Payments">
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
        />

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {duplicateWarning && (
          <div className="p-4 bg-amber-50 border border-amber-300 rounded-md flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <span>{duplicateWarning}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => submitPayment(true)}
                className="px-3 py-1.5 text-xs font-semibold bg-amber-700 text-white rounded"
              >
                Confirm Separate Payment
              </button>
              <button
                type="button"
                onClick={() => setDuplicateWarning('')}
                className="px-3 py-1.5 text-xs border border-amber-400 rounded"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {previewReceipt && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">
                RECEIPT PREVIEW — {previewReceipt.receiptNumber}
              </p>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Close Preview
              </button>
            </div>
            <ReceiptDocument receipt={previewReceipt} />
          </div>
        )}

        {/* Manual Payment Entry Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPayment(false);
          }}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Record Manual Payment</h2>
            <p className="text-xs text-slate-500">
              Every payment is stored permanently with an automatically generated unique receipt. Full and partial payments are supported.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Student</label>
              <select
                required
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value, invoiceId: '' })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="">Select student...</option>
                {students.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.fullName} ({s.studentId} · {s.classId?.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Purpose Category</label>
              <select
                value={form.purposeCategory}
                onChange={(e) => {
                  const cat = e.target.value;
                  const preset = PURPOSE_PRESETS.find((x) => x.category === cat);
                  setForm((p) => ({
                    ...p,
                    purposeCategory: cat,
                    purpose: cat === 'custom' ? '' : preset?.label || p.purpose,
                  }));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {PURPOSE_PRESETS.map((p) => (
                  <option key={p.category} value={p.category}>{p.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Purpose</label>
              <input
                type="text"
                required
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="e.g. School Fees, Bus Fare, Textbooks"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Related Invoice (Optional / Recommended for School Fees)
              </label>
              <select
                value={form.invoiceId}
                onChange={(e) => setForm({ ...form, invoiceId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="">No linked invoice (direct payment)</option>
                {studentInvoices.map((inv) => (
                  <option key={inv._id} value={inv._id}>
                    {inv.invoiceNumber} — Total {formatNaira(inv.totalExpected)} · Bal {formatNaira(inv.balance)} ({inv.status})
                  </option>
                ))}
              </select>
              {selectedInvoice && (
                <p className="text-[11px] font-mono text-[#0A5C36] mt-1">
                  Expected: {formatNaira(selectedInvoice.totalExpected)} · Paid: {formatNaira(selectedInvoice.amountPaid)} · Remaining Balance: {formatNaira(selectedInvoice.balance)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount Received (₦)</label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="e.g. 50000"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
              {selectedInvoice && Number(selectedInvoice.balance) > 0 && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, amount: String(selectedInvoice.balance) }))}
                  className="text-[11px] font-semibold text-[#0B7A4B] hover:underline mt-1"
                >
                  Pay full balance ({formatNaira(selectedInvoice.balance)})
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="pos">POS Terminal</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Transaction / Reference Number (Optional)
              </label>
              <input
                type="text"
                value={form.transactionReference}
                onChange={(e) => setForm({ ...form, transactionReference: e.target.value })}
                placeholder="e.g. GTB-20261014-0091"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Date</label>
              <input
                type="date"
                required
                value={form.paymentDate}
                onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Description / Note (Optional)</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. First installment received from guardian"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !form.studentId}
            className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
          >
            {busy ? 'Recording Payment...' : 'Record Payment & Generate Receipt'}
          </button>
        </form>

        {/* Reversal Modal Form */}
        {reverseTarget && (
          <form onSubmit={handleConfirmReverse} className="bg-rose-50 border border-rose-300 rounded-lg p-5 space-y-3">
            <h3 className="font-serif text-base font-bold text-rose-900">
              Reverse Payment {reverseTarget.paymentReference} ({formatNaira(reverseTarget.amount)})
            </h3>
            <p className="text-xs text-rose-800">
              The original payment record will be permanently preserved. A separate reversal transaction will be logged and any linked invoice balance recalculated.
            </p>
            <input
              type="text"
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Required reason for reversal (e.g. Wrong amount entered / bounced transfer)"
              className="w-full px-3 py-2 text-sm bg-white border border-rose-300 rounded-md"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-md"
              >
                Confirm Reversal
              </button>
              <button
                type="button"
                onClick={() => {
                  setReverseTarget(null);
                  setReverseReason('');
                }}
                className="px-4 py-2 text-xs border border-slate-300 bg-white rounded-md"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Payment History Table */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-bold text-slate-900">Permanent Payment History</h2>
            <div className="flex flex-wrap gap-2">
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">All Methods</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="pos">POS</option>
                <option value="cheque">Cheque</option>
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ref, student, purpose..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded w-56"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date &amp; Ref</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Purpose &amp; Invoice</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-sm text-slate-500">Loading payment history...</td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-sm text-slate-500">No payments recorded yet.</td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p._id} className={p.entryType === 'reversal' ? 'bg-rose-50/40' : ''}>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-mono font-semibold text-slate-900 block">{p.paymentReference}</span>
                        <span className="font-mono text-slate-500">{p.paymentDate}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{p.snapshotStudentName}</span>
                        <span className="block font-mono text-xs text-slate-500">
                          {p.snapshotStudentId} · {p.snapshotClassName}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-medium text-slate-900 block">{p.purpose}</span>
                        <span className="font-mono text-slate-500">
                          {p.invoiceId?.invoiceNumber || 'Direct Payment'}
                          {p.transactionReference ? ` · ${p.transactionReference}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{formatPaymentMethod(p.paymentMethod)}</td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                          p.amount < 0 ? 'text-rose-700' : 'text-[#0A5C36]'
                        }`}
                      >
                        {formatNaira(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {p.entryType === 'reversal' ? (
                          <span className="font-semibold text-rose-700">Reversal Entry</span>
                        ) : p.isReversed ? (
                          <span className="font-semibold text-rose-700" title={p.reversalReason}>
                            Reversed
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-700">Confirmed</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {p.receipt?._id && (
                          <button
                            type="button"
                            onClick={() => handleOpenReceipt(p.receipt._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                          >
                            <ReceiptIcon className="w-3.5 h-3.5" /> Receipt
                          </button>
                        )}
                        {p.entryType === 'payment' && !p.isReversed && (
                          <button
                            type="button"
                            onClick={() => {
                              setReverseTarget(p);
                              setReverseReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-rose-200 text-rose-700 rounded hover:bg-rose-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Reverse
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
