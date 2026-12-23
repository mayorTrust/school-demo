import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import { formatNaira, formatPaymentMethod } from '../../../utils/financeHelpers.js';

export default function FinanceOverview() {
  const periods = useFinancePeriods();
  const cacheKey = `overview:${periods.sessionId || 'cur'}:${periods.termId || 'cur'}`;
  const [data, setData] = useState(() => periods.getCached(cacheKey) || null);
  const [loading, setLoading] = useState(() => !periods.getCached(cacheKey));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const reqIdRef = useRef(0);

  const loadOverview = useCallback(
    async ({ force = false } = {}) => {
      if (!periods.ready) return;
      const reqId = ++reqIdRef.current;
      const cached = !force ? periods.getCached(cacheKey) : null;
      if (cached) {
        setData(cached);
        setLoading(false);
        setRefreshing(true);
      } else {
        setLoading((prev) => (data ? prev : true));
        setRefreshing(true);
      }
      setError('');

      try {
        const params = new URLSearchParams();
        if (periods.sessionId) params.set('sessionId', periods.sessionId);
        if (periods.termId) params.set('termId', periods.termId);

        const res = await api.get(`/finance/overview?${params.toString()}`);
        if (reqId !== reqIdRef.current) return;
        setData(res.data);
        periods.setCached(cacheKey, res.data);
      } catch (e) {
        if (reqId !== reqIdRef.current) return;
        setError(e.response?.data?.error || 'Unable to load financial overview.');
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [periods.ready, periods.sessionId, periods.termId, periods.dataVersion, cacheKey]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const summary = data?.summary || {};
  const pct = Number(summary.collectionPercentage || 0);
  const classBreakdown = data?.classBreakdown || [];
  const recentPayments = data?.recentPayments || [];

  return (
    <PortalLayout title="School Management Overview" breadcrumb="School Management / Overview">
      <div className="space-y-6">
        <FinancePeriodBar
          sessions={periods.sessions}
          terms={periods.terms}
          sessionId={periods.sessionId}
          termId={periods.termId}
          onSessionChange={periods.setSessionId}
          onTermChange={periods.setTermId}
          onRefresh={() => loadOverview({ force: true })}
          refreshing={refreshing}
          actions={
            <>
              <Link
                to="/portal/admin/school/payments"
                className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] whitespace-nowrap"
              >
                Record Payment
              </Link>
              <Link
                to="/portal/admin/school/invoices"
                className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 whitespace-nowrap"
              >
                Manage Invoices
              </Link>
            </>
          }
        />

        {(error || periods.metaError) && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-800 flex items-center justify-between gap-3">
            <span>{error || periods.metaError}</span>
            <button
              type="button"
              onClick={() => {
                periods.reloadMetadata();
                loadOverview({ force: true });
              }}
              className="px-3 py-1 text-xs font-semibold bg-white border border-rose-300 rounded hover:bg-rose-100 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Total Expected Revenue</p>
                <p className="font-mono text-xl font-bold text-slate-900 mt-2 tabular-nums">
                  {formatNaira(summary.totalExpected)}
                </p>
                <p className="text-xs text-slate-500 mt-1">{summary.issuedInvoicesCount || 0} issued invoice(s)</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Total Amount Collected</p>
                <p className="font-mono text-xl font-bold text-[#0A5C36] mt-2 tabular-nums">
                  {formatNaira(summary.totalCollected)}
                </p>
                <p className="text-xs text-slate-500 mt-1">Net of reversals</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Outstanding Fees</p>
                <p className="font-mono text-xl font-bold text-amber-700 mt-2 tabular-nums">
                  {formatNaira(summary.totalOutstanding)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {(summary.statusCounts?.issued || 0) + (summary.statusCounts?.partial || 0)} unpaid/partial
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Registered Students</p>
                <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-2 tabular-nums">
                  {summary.registeredStudents || 0}
                </p>
                <p className="text-xs text-slate-500 mt-1">Active enrollment</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">Collection Rate</p>
                <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-2 tabular-nums">{pct}%</p>
                <p className="text-xs text-slate-500 mt-1">{summary.statusCounts?.paid || 0} fully paid</p>
              </div>
            </section>

            {/* Financial Collection Progress */}
            <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-slate-900">Financial Collection Progress</h2>
                  <p className="text-xs text-slate-500">
                    {data?.session?.name || 'Session'} · {data?.term?.name || 'Term'} invoiced collections vs expected total
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#0A5C36] tabular-nums">{pct}% collected</span>
              </div>
              <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-[#0A5C36] rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-4 text-xs text-slate-600 font-mono tabular-nums">
                <span>Collected against invoices: {formatNaira(summary.totalInvoicedPaid)}</span>
                <span>Remaining balance: {formatNaira(summary.totalOutstanding)}</span>
                <span>Draft invoices pending issue: {summary.draftInvoicesCount || 0}</span>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
                <h3 className="font-serif text-lg font-bold text-slate-900 mb-1">Revenue by Class</h3>
                <p className="text-xs text-slate-500 mb-4">Expected vs collected fees per class level</p>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={classBreakdown} margin={{ top: 5, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="className" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => `₦${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(val) => formatNaira(val)} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="expected" name="Expected" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="collected" name="Collected" fill="#0A5C36" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="font-serif text-lg font-bold text-slate-900">Recent Payments</h3>
                  <Link to="/portal/admin/school/payments" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                    View All
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {recentPayments.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500">No payments recorded for this academic period yet.</p>
                  ) : (
                    recentPayments.map((p) => (
                      <div key={p._id} className="px-6 py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{p.snapshotStudentName}</p>
                          <p className="text-slate-500 truncate">
                            {p.paymentReference} · {formatPaymentMethod(p.paymentMethod)} · {p.paymentDate}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            p.amount < 0 ? 'text-rose-700' : 'text-[#0A5C36]'
                          }`}
                        >
                          {formatNaira(p.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </PortalLayout>
  );
}
