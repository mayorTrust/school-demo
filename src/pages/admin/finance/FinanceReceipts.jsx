import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import PopupSelect from '../../../components/PopupSelect.jsx';
import ReceiptDocument from '../../../components/ReceiptDocument.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import {
  formatNaira,
  formatPaymentMethod,
  receiptStatusBadge,
  receiptStatusLabel,
} from '../../../utils/financeHelpers.js';

const RECEIPT_STATUS_OPTIONS = [
  { value: '', label: 'All Receipt Statuses' },
  { value: 'paid', label: 'Fully Paid' },
  { value: 'partial', label: 'Partial Payment' },
  { value: 'recorded', label: 'Recorded (Direct)' },
  { value: 'reversed', label: 'Reversed' },
];

export default function FinanceReceipts() {
  const periods = useFinancePeriods();
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const cacheKey = `receipts:${periods.sessionId || 'cur'}:${periods.termId || 'cur'}:${classFilter}:${statusFilter}:${search.trim()}`;

  const [receipts, setReceipts] = useState(() => periods.getCached(cacheKey) || []);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(() => !periods.getCached(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');
  const reqIdRef = useRef(0);

  const loadReceipts = useCallback(
    async ({ force = false } = {}) => {
      if (!periods.ready) return;
      const reqId = ++reqIdRef.current;
      const cached = !force ? periods.getCached(cacheKey) : null;
      if (cached) {
        setReceipts(cached);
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
        if (statusFilter) params.set('paymentStatus', statusFilter);
        if (search.trim()) params.set('search', search.trim());

        const { data } = await api.get(`/finance/receipts?${params.toString()}`);
        if (reqId !== reqIdRef.current) return;
        const list = data || [];
        setReceipts(list);
        periods.setCached(cacheKey, list);
      } catch (e) {
        if (reqId !== reqIdRef.current) return;
        setErr(e.response?.data?.error || 'Unable to load payment receipts.');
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
    loadReceipts();
  }, [loadReceipts]);

  const hasFilters = Boolean(classFilter || statusFilter || search.trim());

  return (
    <PortalLayout title="Payment Receipts" breadcrumb="School Management / Receipts">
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
          onRefresh={() => loadReceipts({ force: true })}
          refreshing={refreshing}
        >
          <div className="w-full sm:w-auto sm:min-w-[180px] flex-1 sm:flex-initial">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Receipt Status</label>
            <PopupSelect
              ariaLabel="Filter by receipt status"
              options={RECEIPT_STATUS_OPTIONS}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
          <div className="w-full sm:w-auto sm:min-w-[210px] flex-1 sm:flex-initial">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Search Receipt</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Receipt no. or student..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md min-h-[38px]"
              />
            </div>
          </div>
        </FinancePeriodBar>

        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {selected && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">RECEIPT PREVIEW — {selected.receiptNumber}</p>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Close Preview
              </button>
            </div>
            <ReceiptDocument receipt={selected} />
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Receipt No.</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Invoice / Date</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount Paid</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance After</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading && receipts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-sm text-slate-500">Loading receipts...</td>
                  </tr>
                ) : receipts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-sm text-slate-500">
                      No payment receipts issued for this academic period yet.
                    </td>
                  </tr>
                ) : (
                  receipts.map((r) => (
                    <tr key={r._id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">{r.receiptNumber}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{r.snapshotStudent?.fullName}</span>
                        <span className="block font-mono text-xs text-slate-500">
                          {r.snapshotStudent?.studentId} · {r.snapshotStudent?.className}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-medium text-slate-900 block">{r.invoiceNumber || 'Direct Payment'}</span>
                        <span className="font-mono text-slate-500">{r.paymentDate}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{formatPaymentMethod(r.paymentMethod)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                        {formatNaira(r.currentPayment)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatNaira(r.outstandingBalance)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded border ${receiptStatusBadge(
                            r.paymentStatus
                          )}`}
                        >
                          {receiptStatusLabel(r.paymentStatus)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(r);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" /> Preview / PDF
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
