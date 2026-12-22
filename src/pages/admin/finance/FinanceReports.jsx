import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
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

export default function FinanceReports() {
  const periods = useFinancePeriods();
  const [reportType, setReportType] = useState('class_revenue');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    if (!periods.ready) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: reportType });
      if (periods.sessionId) params.set('sessionId', periods.sessionId);
      if (periods.termId) params.set('termId', periods.termId);
      if (classFilter) params.set('classId', classFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const { data } = await api.get(`/finance/reports?${params.toString()}`);
      setReportData(data);
    } finally {
      setLoading(false);
    }
  }, [periods.ready, reportType, periods.sessionId, periods.termId, classFilter, statusFilter, startDate, endDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const rows = reportData?.rows || [];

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
        >
          {(reportType === 'outstanding_balances' || reportType === 'term_history') && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Statuses</option>
              {reportType === 'outstanding_balances' ? (
                <>
                  <option value="issued">Issued / Unpaid</option>
                  <option value="partial">Partially Paid</option>
                  <option value="paid">Paid in Full</option>
                </>
              ) : (
                <>
                  <option value="active">Confirmed Payments</option>
                  <option value="reversed">Reversed / Reversals</option>
                </>
              )}
            </select>
          )}
          {(reportType === 'term_history' || reportType === 'daily_collections') && (
            <>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                aria-label="Start date"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-md"
                aria-label="End date"
              />
            </>
          )}
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        </FinancePeriodBar>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
              {REPORT_TYPES.find((r) => r.key === reportType)?.label}
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              {reportData?.session?.name || ''} · {reportData?.term?.name || ''}
            </span>
          </div>

          {loading ? (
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
                    <th className="py-3 px-4 font-semibold">Purpose</th>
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
                      <td className="py-3 px-4 text-xs">{r.purpose}</td>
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
