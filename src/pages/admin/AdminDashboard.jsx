import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/overview')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <PortalLayout title="Administration Overview" breadcrumb="Admin Console">
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </PortalLayout>
    );
  }

  const stats = data?.stats || {};
  const logs = data?.recentLogs || [];
  const chartData = data?.classPerformance || [];

  return (
    <PortalLayout title="School Administration Console" breadcrumb="Admin Console / Overview">
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">ACTIVE ACADEMIC PERIOD</p>
            <h2 className="font-serif text-2xl font-bold text-[#0A5C36] mt-1">
              {data?.currentSession?.name || '2026/2027'} · {data?.currentTerm?.name || 'First Term'}
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/portal/admin/results"
              className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
            >
              Publish Report Cards
            </Link>
            <Link
              to="/portal/admin/students"
              className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50"
            >
              Manage Students
            </Link>
          </div>
        </div>

        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Active Students', value: stats.students || 0 },
            { label: 'Teachers', value: stats.teachers || 0 },
            { label: 'Classes', value: stats.classes || 0 },
            { label: 'Attendance Rate', value: `${stats.attendanceRate ?? 100}%` },
            { label: 'Online Exams', value: stats.examsCount || 0 },
            { label: 'Pending Admissions', value: stats.pendingAdmissions || 0 },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-5">
              <p className="text-xs text-slate-500">{kpi.label}</p>
              <p className="font-mono text-2xl font-bold text-[#0A5C36] mt-2 tabular-nums">{kpi.value}</p>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="font-serif text-lg font-bold text-slate-900 mb-1">Class Academic Performance Comparison</h3>
            <p className="text-xs text-slate-500 mb-4">Mean recorded score (%) per secondary class level</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="className" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="averageScore" fill="#0A5C36" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-slate-900">Recent Audit &amp; Activity Logs</h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No recent administrative events logged.</p>
              ) : (
                logs.map((log) => (
                  <div key={log._id} className="px-6 py-3 text-xs space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{log.action}</span>
                      <span className="font-mono text-slate-500">
                        {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      {log.userName} ({log.role}) · {log.details}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
