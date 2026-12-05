import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PortalLayout from '../../components/PortalLayout.jsx';
import WardSelectorBar, { useActiveWard } from '../../components/WardSelectorBar.jsx';
import api from '../../services/api.js';

export default function ParentResults() {
  const { children, activeWard, activeWardId, setActiveWardId } = useActiveWard();
  const [results, setResults] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWardId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setSelectedPeriod('all');
    api
      .get(`/results?studentId=${activeWardId}`)
      .then((res) => setResults(res.data || []))
      .finally(() => setLoading(false));
  }, [activeWardId]);

  const periods = Array.from(
    new Map(
      results.map((r) => {
        const key = `${r.sessionId?._id || ''}_${r.termId?._id || ''}`;
        const label = `${r.sessionId?.name || 'Session'} · ${r.termId?.name || 'Term'}`;
        return [key, label];
      })
    ).entries()
  );

  const filtered = results.filter((r) => {
    if (selectedPeriod === 'all') return true;
    const key = `${r.sessionId?._id || ''}_${r.termId?._id || ''}`;
    return key === selectedPeriod;
  });

  const avg =
    filtered.length > 0
      ? Math.round((filtered.reduce((s, r) => s + Number(r.totalScore || 0), 0) / filtered.length) * 10) / 10
      : 0;

  const chartData = filtered.map((r) => ({
    subject: r.subjectId?.code || r.subjectId?.name?.slice(0, 6),
    total: r.totalScore,
  }));

  return (
    <PortalLayout title="Ward Academic Results" breadcrumb="Parent Portal / Results">
      <div className="space-y-6">
        <WardSelectorBar childrenList={children} activeWard={activeWard} onSelectWard={setActiveWardId} />

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Published Subject Average</p>
            <p className="font-mono text-2xl font-bold text-[#0A5C36] tabular-nums">{avg}%</p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Session / Term:</label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="all">All Published Terms</option>
              {periods.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {chartData.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="font-serif text-lg font-bold text-slate-900 mb-4">Subject Score Comparison</h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="total" fill="#0A5C36" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {loading ? (
            <p className="p-6 text-sm text-slate-500">Loading published results...</p>
          ) : filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No published results available for this selection.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-6 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold">Session / Term</th>
                    <th className="py-3 px-4 font-semibold text-right">CA (20)</th>
                    <th className="py-3 px-4 font-semibold text-right">Test (20)</th>
                    <th className="py-3 px-4 font-semibold text-right">Exam (60)</th>
                    <th className="py-3 px-4 font-semibold text-right">Total (100)</th>
                    <th className="py-3 px-4 font-semibold text-center">Grade</th>
                    <th className="py-3 px-6 font-semibold">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50">
                      <td className="py-3 px-6 font-semibold text-slate-900">{r.subjectId?.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {r.sessionId?.name} · {r.termId?.name}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{r.caScore}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{r.testScore}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{r.examScore}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#0A5C36] tabular-nums">
                        {r.totalScore}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold">{r.grade}</td>
                      <td className="py-3 px-6 text-slate-600">{r.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
