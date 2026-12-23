import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import PopupSelect from '../../../components/PopupSelect.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import { formatNaira, formatPaymentMethod, invoiceStatusLabel } from '../../../utils/financeHelpers.js';
import { exportRowsToExcel } from '../../../utils/pdfReportCard.js';

const REPORT_TYPES = [
  { key: 'class_revenue', label: 'Class-by-Class Revenue' },
  { key: 'outstanding_balances', label: 'Student Outstanding Balances' },
  { key: 'transportation_revenue', label: 'Transportation Revenue' },
  { key: 'term_history', label: 'Term Payment History' },
  { key: 'daily_collections', label: 'Daily Payment Collections' },
];

const OUTSTANDING_STATUS_OPTIONS = [
  { value: '', label: 'All Outstanding' },
  { value: 'issued', label: 'Issued / Unpaid' },
  { value: 'partial', label: 'Partially Paid' },
  { value: 'paid', label: 'Paid in Full' },
];

const HISTORY_STATUS_OPTIONS = [
  { value: '', label: 'All Transactions' },
  { value: 'active', label: 'Confirmed Payments' },
  { value: 'reversed', label: 'Reversed / Reversals' },
];

export default function FinanceReports() {
  const periods = useFinancePeriods();
  const [reportType, setReportType] = useState('class_revenue');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const cacheKey = `reports:${reportType}:${periods.sessionId || 'cur'}:${periods.termId || 'cur'}:${classFilter}:${statusFilter}:${startDate}:${endDate}`;

  const [reportData, setReportData] = useState(() => periods.getCached(cacheKey) || null);
  const [loading, setLoading] = useState(() => !periods.getCached(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');
  const reqIdRef = useRef(0);

  const loadReport = useCallback(
    async ({ force = false } = {}) => {
      if (!periods.ready) return;
      const reqId = ++reqIdRef.current;
      const cached = !force ? periods.getCached(cacheKey) : null;
      if (cached) {
        setReportData(cached);
        setLoading(false);
        setRefreshing(true);
      } else {
        setRefreshing(true);
      }
      setErr('');

      try {
        const params = new URLSearchParams({ type: reportType });
        if (periods.sessionId) params.set('sessionId', periods.sessionId);
        if (periods.termId) params.set('termId', periods.termId);
        if (classFilter) params.set('classId', classFilter);
        if (statusFilter) params.set('status', statusFilter);
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        const { data } = await api.get(`/finance/reports?${params.toString()}`);
        if (reqId !== reqIdRef.current) return;
        setReportData(data);
        periods.setCached(cacheKey, data);
      } catch (e) {
        if (reqId !== reqIdRef.current) return;
        setErr(e.response?.data?.error || 'Unable to generate financial report.');
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [periods.ready, periods.sessionId, periods.termId, periods.dataVersion, reportType, classFilter, statusFilter, startDate, endDate, cacheKey]
  );

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const rawRows = reportData?.rows || [];
  const rows = useMemo(() => {
    if (reportType !== 'outstanding_balances') return rawRows;
    const q = search.trim().toLowerCase();
    if (!q) return rawRows;
    return rawRows.filter(
      (r) =>
        String(r.studentName || '').toLowerCase().includes(q) ||
        String(r.studentId || '').toLowerCase().includes(q) ||
        String(r.invoiceNumber || '').toLowerCase().includes(q) ||
        String(r.className || '').toLowerCase().includes(q)
    );
  }, [rawRows, reportType, search]);

  const hasFilters = Boolean(classFilter || statusFilter || startDate || endDate || search.trim());

  const handleExport = () => {
    if (rows.length === 0) return;
    exportRowsToExcel(rows, reportType, `Crestview_${reportType}_Report.xlsx`);
  };

  return (
    <PortalLayout title="Financial Reports" breadcrumb="School Management / Reports">
      <div className="space-y-6">
        {/* Report Selector Tabs */}
        <div className="flex flex-wrap gap-2">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.key}
              type="button"
              onClick={() => {
                setReportType(rt.key);
                setStatusFilter('');
                setSearch('');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors ${
                reportType === rt.key
                  ? 'bg-[#0A5C36] text-white border-[#0A5C36]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {rt.label}
            </button>
          ))}
        </div>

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
            setStartDate('');
            setEndDate('');
          }}
          onRefresh={() => loadReport({ force: true })}
          refreshing={refreshing}
          actions={
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </button>
          }
        >
          {(reportType === 'outstanding_balances' || reportType === 'term_history') && (
            <div className="w-full sm:w-auto sm:min-w-[175px] flex-1 sm:flex-initial">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <PopupSelect
                ariaLabel="Filter report status"
                options={reportType === 'outstanding_balances' ? OUTSTANDING_STATUS_OPTIONS : HISTORY_STATUS_OPTIONS}
                value={statusFilter}
                onChange={setStatusFilter}
              />
            </div>
          )}
          {reportType === 'outstanding_balances' && (
            <div className="w-full sm:w-auto sm:min-w-[220px] flex-1 sm:flex-initial">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Search Student</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Student name, ID or invoice..."
                  aria-label="Search students with outstanding balances"
                  className="w-full pl-9 pr-8 py-2 text-sm border border-slate-300 rounded-md min-h-[38px]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
          {(reportType === 'term_history' || reportType === 'daily_collections') && (
            <>
              <div className="w-full sm:w-auto sm:min-w-[145px] flex-1 sm:flex-initial">
                <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md min-h-[38px]"
                  aria-label="Start date"
                />
              </div>
              <div className="w-full sm:w-auto sm:min-w-[145px] flex-1 sm:flex-initial">
                <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md min-h-[38px]"
                  aria-label="End date"
                />
              </div>
            </>
          )}
        </FinancePeriodBar>

        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
                {REPORT_TYPES.find((r) => r.key === reportType)?.label}
              </h2>
              {reportType === 'outstanding_balances' && rawRows.length > 0 && (
                <span className="text-xs font-mono text-slate-500">
                  ({search.trim() ? `${rows.length} of ${rawRows.length}` : rows.length})
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500 font-mono">
              {reportData?.session?.name || ''} · {reportData?.term?.name || ''}
            </span>
          </div>

          {loading && !reportData ? (
            <div className="p-8 text-center text-sm text-slate-500">Generating report...</div>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No records match the selected filters.</div>
          ) : reportType === 'class_revenue' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Class</th>
                    <th className="py-3 px-4 font-semibold text-right">Invoiced</th>
                    <th className="py-3 px-4 font-semibold text-right">Expected</th>
                    <th className="py-3 px-4 font-semibold text-right">Collected</th>
                    <th className="py-3 px-4 font-semibold text-right">Outstanding</th>
                    <th className="py-3 px-6 font-semibold text-right">Collection %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r) => (
                    <tr key={r.className}>
                      <td className="py-3 px-6 font-semibold text-slate-900">{r.className}</td>
                      <td className="py-3 px-4 text-right font-mono">{r.studentsCount}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.expected)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A5C36]">{formatNaira(r.collected)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{formatNaira(r.outstanding)}</td>
                      <td className="py-3 px-6 text-right font-mono font-bold">{r.collectionPercentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : reportType === 'outstanding_balances' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Invoice</th>
                    <th className="py-3 px-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Class</th>
                    <th className="py-3 px-4 font-semibold text-right">Expected</th>
                    <th className="py-3 px-4 font-semibold text-right">Paid</th>
                    <th className="py-3 px-4 font-semibold text-right">Balance</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r) => (
                    <tr key={r.invoiceId}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold">{r.invoiceNumber}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{r.studentName}</span>
                        <span className="block font-mono text-xs text-slate-500">{r.studentId}</span>
                      </td>
                      <td className="py-3 px-4">{r.className}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.totalExpected)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A5C36]">{formatNaira(r.amountPaid)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-amber-700">
                        {formatNaira(r.balance)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">{invoiceStatusLabel(r.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : reportType === 'transportation_revenue' ? (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-6 font-semibold">Option</th>
                      <th className="py-3 px-4 font-semibold text-right">Unit Charge</th>
                      <th className="py-3 px-4 font-semibold text-right">Registered</th>
                      <th className="py-3 px-4 font-semibold text-right">Expected Revenue</th>
                      <th className="py-3 px-4 font-semibold text-right">Est. Collected</th>
                      <th className="py-3 px-6 font-semibold text-right">Est. Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((r) => (
                      <tr key={r.option}>
                        <td className="py-3 px-6 font-semibold text-slate-900">{r.label}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.unitCharge)}</td>
                        <td className="py-3 px-4 text-right font-mono">{r.registeredStudents}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.expectedRevenue)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A5C36]">
                          {formatNaira(r.estimatedCollected)}
                        </td>
                        <td className="py-3 px-6 text-right font-mono tabular-nums text-amber-700">
                          {formatNaira(r.estimatedOutstanding)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {Number(reportData?.directTransportPaid || 0) > 0 && (
                <p className="px-6 pb-4 text-xs text-slate-600 font-mono">
                  Additional direct transportation payments (unlinked to invoices):{' '}
                  <strong>{formatNaira(reportData.directTransportPaid)}</strong>
                </p>
              )}
            </div>
          ) : reportType === 'term_history' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Date &amp; Ref</th>
                    <th className="py-3 px-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Reference / Note</th>
                    <th className="py-3 px-4 font-semibold">Method</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r) => (
                    <tr key={r.paymentId}>
                      <td className="py-3 px-4 text-xs font-mono">
                        <span className="font-semibold block">{r.paymentReference}</span>
                        <span className="text-slate-500">{r.paymentDate}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{r.studentName}</span>
                        <span className="block text-xs text-slate-500">{r.className}</span>
                      </td>
                      <td className="py-3 px-4 text-xs">{r.transactionReference || '—'}</td>
                      <td className="py-3 px-4 text-xs">{formatPaymentMethod(r.method)}</td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                          r.amount < 0 ? 'text-rose-700' : 'text-[#0A5C36]'
                        }`}
                      >
                        {formatNaira(r.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        {r.entryType === 'reversal' ? 'Reversal' : r.isReversed ? 'Reversed' : 'Confirmed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Transactions</th>
                    <th className="py-3 px-4 font-semibold text-right">Cash</th>
                    <th className="py-3 px-4 font-semibold text-right">Bank Transfer</th>
                    <th className="py-3 px-4 font-semibold text-right">Other</th>
                    <th className="py-3 px-4 font-semibold text-right">Reversals</th>
                    <th className="py-3 px-6 font-semibold text-right">Net Collected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((r) => (
                    <tr key={r.date}>
                      <td className="py-3 px-6 font-mono font-semibold text-slate-900">{r.date}</td>
                      <td className="py-3 px-4 text-right font-mono">{r.transactionCount}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.cashTotal)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.transferTotal)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNaira(r.otherTotal)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700">
                        {r.reversals > 0 ? `-${formatNaira(r.reversals)}` : '₦0.00'}
                      </td>
                      <td className="py-3 px-6 text-right font-mono tabular-nums font-bold text-[#0A5C36]">
                        {formatNaira(r.netCollected)}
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
