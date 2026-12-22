import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Search, X } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import {
  formatNaira,
  formatPaymentMethod,
  formatTransport,
  invoiceStatusBadge,
  invoiceStatusLabel,
} from '../../../utils/financeHelpers.js';

export default function FinanceStudents() {
  const periods = useFinancePeriods();
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [transportFilter, setTransportFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedProfile, setSelectedProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadDirectory = useCallback(async () => {
    if (!periods.ready) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (periods.sessionId) params.set('sessionId', periods.sessionId);
      if (periods.termId) params.set('termId', periods.termId);
      if (classFilter) params.set('classId', classFilter);
      if (transportFilter) params.set('transportationOption', transportFilter);
      if (search.trim()) params.set('search', search.trim());

      const { data } = await api.get(`/finance/students?${params.toString()}`);
      setStudents(data.students || []);
    } finally {
      setLoading(false);
    }
  }, [periods.ready, periods.sessionId, periods.termId, classFilter, transportFilter, search]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const openProfile = async (studentId) => {
    setProfileLoading(true);
    try {
      const params = new URLSearchParams();
      if (periods.sessionId) params.set('sessionId', periods.sessionId);
      if (periods.termId) params.set('termId', periods.termId);
      const { data } = await api.get(`/finance/students/${studentId}?${params.toString()}`);
      setSelectedProfile(data);
    } finally {
      setProfileLoading(false);
    }
  };

  return (
    <PortalLayout title="Students Financial Directory" breadcrumb="School Management / Students">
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
        >
          <select
            value={transportFilter}
            onChange={(e) => setTransportFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="">All Transport Options</option>
            <option value="none">No Transport</option>
            <option value="one_way">One-way</option>
            <option value="two_way">Two-way</option>
          </select>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, admission no. or class..."
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md w-60"
            />
          </div>
        </FinancePeriodBar>

        {/* Student Financial Profile Panel */}
        {(selectedProfile || profileLoading) && (
          <section className="bg-white border border-[#0A5C36] rounded-lg p-6 space-y-5">
            {profileLoading ? (
              <p className="text-sm text-slate-500">Loading student financial profile...</p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="font-mono text-xs text-[#B68D40] font-semibold">
                      {selectedProfile.student.studentId} · {selectedProfile.student.classId?.name}{' '}
                      {selectedProfile.student.armId?.name || ''}
                    </p>
                    <h2 className="font-serif text-2xl font-bold text-[#0A5C36] mt-0.5">
                      {selectedProfile.student.fullName}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      Age: <strong>{selectedProfile.student.age ?? '—'}</strong> · Transportation:{' '}
                      <strong>{formatTransport(selectedProfile.student.transportationOption)}</strong> · Guardian:{' '}
                      <strong>{selectedProfile.student.guardianName || '—'}</strong>{' '}
                      {selectedProfile.student.guardianPhone || ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/portal/admin/school/payments?studentId=${selectedProfile.student._id}`}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
                    >
                      Record Payment
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(null)}
                      className="p-2 text-slate-500 hover:bg-slate-100 rounded-md"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 bg-[#F3F8F4] border border-slate-200 rounded-md">
                    <p className="text-xs text-slate-500">Total Expected Fees</p>
                    <p className="font-mono text-lg font-bold text-slate-900 mt-1">
                      {formatNaira(selectedProfile.summary.totalExpected)}
                    </p>
                  </div>
                  <div className="p-4 bg-[#F3F8F4] border border-slate-200 rounded-md">
                    <p className="text-xs text-slate-500">Total Paid (Net)</p>
                    <p className="font-mono text-lg font-bold text-[#0A5C36] mt-1">
                      {formatNaira(selectedProfile.summary.totalPaid)}
                    </p>
                  </div>
                  <div className="p-4 bg-[#F3F8F4] border border-slate-200 rounded-md">
                    <p className="text-xs text-slate-500">Outstanding Balance</p>
                    <p className="font-mono text-lg font-bold text-amber-700 mt-1">
                      {formatNaira(selectedProfile.summary.totalOutstanding)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">
                      Invoices ({selectedProfile.invoices?.length || 0})
                    </h3>
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
                      {(selectedProfile.invoices || []).length === 0 ? (
                        <p className="p-4 text-xs text-slate-500">No invoices for this period.</p>
                      ) : (
                        selectedProfile.invoices.map((inv) => (
                          <div key={inv._id} className="p-3 text-xs flex items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-semibold text-slate-900">{inv.invoiceNumber}</span>
                              <span className="block text-slate-500">
                                {inv.snapshotSessionName} · {inv.snapshotTermName}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-mono font-bold block">
                                Bal: {formatNaira(inv.balance)}
                              </span>
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded border ${invoiceStatusBadge(
                                  inv.status
                                )}`}
                              >
                                {invoiceStatusLabel(inv.status)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">
                      Payment History ({selectedProfile.payments?.length || 0})
                    </h3>
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
                      {(selectedProfile.payments || []).length === 0 ? (
                        <p className="p-4 text-xs text-slate-500">No payments recorded for this period.</p>
                      ) : (
                        selectedProfile.payments.map((p) => (
                          <div key={p._id} className="p-3 text-xs flex items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-slate-900">{p.purpose}</span>
                              <span className="block text-slate-500">
                                {p.paymentDate} · {formatPaymentMethod(p.paymentMethod)} · {p.paymentReference}
                                {p.isReversed ? ' · Reversed' : p.entryType === 'reversal' ? ' · Reversal' : ''}
                              </span>
                            </div>
                            <span
                              className={`font-mono font-bold ${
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
          </section>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-6 font-semibold">Admission No.</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Class</th>
                  <th className="py-3 px-4 font-semibold">Transport</th>
                  <th className="py-3 px-4 font-semibold text-right">Expected Fees</th>
                  <th className="py-3 px-4 font-semibold text-right">Paid</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance</th>
                  <th className="py-3 px-6 font-semibold text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-sm text-slate-500">
                      Loading student financial directory...
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-sm text-slate-500">
                      No matching students found.
                    </td>
                  </tr>
                ) : (
                  students.map((s) => (
                    <tr key={s._id}>
                      <td className="py-3 px-6 font-mono text-xs text-slate-600">{s.studentId}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{s.fullName}</span>
                        <span className="block text-xs text-slate-500">Age {s.age ?? '—'}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {s.classId?.name} {s.armId?.name || ''}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {formatTransport(s.transportationOption)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatNaira(s.totalExpected)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A5C36]">
                        {formatNaira(s.totalPaid)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          s.outstandingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatNaira(s.outstandingBalance)}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => openProfile(s._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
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
