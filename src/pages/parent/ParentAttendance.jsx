import { useEffect, useState } from 'react';
import PortalLayout from '../../components/PortalLayout.jsx';
import WardSelectorBar, { useActiveWard } from '../../components/WardSelectorBar.jsx';
import api from '../../services/api.js';

export default function ParentAttendance() {
  const { children, activeWard, activeWardId, setActiveWardId } = useActiveWard();
  const [data, setData] = useState({
    records: [],
    summary: { totalDays: 0, present: 0, absent: 0, late: 0, excused: 0, percentage: 100 },
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWardId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get(`/attendance?studentId=${activeWardId}`)
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [activeWardId]);

  const { summary, records } = data;

  const statusText = (status) => {
    if (status === 'present') return <span className="text-emerald-700 font-semibold">Present</span>;
    if (status === 'absent') return <span className="text-rose-700 font-semibold">Absent</span>;
    if (status === 'late') return <span className="text-amber-700 font-semibold">Late Arrival</span>;
    return <span className="text-sky-700 font-semibold">Excused Absence</span>;
  };

  return (
    <PortalLayout title="Ward Attendance Records" breadcrumb="Parent Portal / Attendance">
      <div className="space-y-6">
        <WardSelectorBar childrenList={children} activeWard={activeWard} onSelectWard={setActiveWardId} />

        <section className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Attendance Rate</p>
            <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-1 tabular-nums">{summary.percentage}%</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Days Recorded</p>
            <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">{summary.totalDays}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Present</p>
            <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{summary.present}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Absent</p>
            <p className="font-mono text-2xl font-bold text-rose-700 mt-1 tabular-nums">{summary.absent}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Late / Excused</p>
            <p className="font-mono text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              {(summary.late || 0) + (summary.excused || 0)}
            </p>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-serif text-lg font-bold text-slate-900">
              Daily Roll Call History {activeWard ? `— ${activeWard.fullName}` : ''}
            </h2>
          </div>
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading attendance log...</div>
          ) : records.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No attendance entries recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Date</th>
                    <th className="py-3 px-6 font-semibold">Status</th>
                    <th className="py-3 px-6 font-semibold">Subject / Session</th>
                    <th className="py-3 px-6 font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50">
                      <td className="py-3 px-6 font-mono tabular-nums text-slate-900">{r.date}</td>
                      <td className="py-3 px-6">{statusText(r.status)}</td>
                      <td className="py-3 px-6 text-slate-600">{r.subjectId?.name || 'Daily Roll Call'}</td>
                      <td className="py-3 px-6 text-slate-600">{r.remark || '—'}</td>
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
