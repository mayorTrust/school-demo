import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BookOpen, Calendar, FileSpreadsheet, FileText } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import WardSelectorBar, { useActiveWard } from '../../components/WardSelectorBar.jsx';
import api from '../../services/api.js';

export default function ParentDashboard() {
  const { children, activeWard, activeWardId, setActiveWardId } = useActiveWard();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const qs = activeWardId ? `?studentId=${activeWardId}` : '';
    api
      .get(`/parents/dashboard${qs}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Unable to load parent dashboard'))
      .finally(() => setLoading(false));
  }, [activeWardId]);

  if (loading) {
    return (
      <PortalLayout title="Parent & Guardian Portal" breadcrumb="Parent Portal / Dashboard">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </PortalLayout>
    );
  }

  if (error || !data) {
    return (
      <PortalLayout title="Parent & Guardian Portal" breadcrumb="Parent Portal / Dashboard">
        <div className="p-6 bg-white border border-rose-200 rounded-lg text-sm text-rose-700">
          {error || 'Parent dashboard unavailable'}
        </div>
      </PortalLayout>
    );
  }

  const ward = data.activeChild || activeWard;
  const wardList = data.children?.length ? data.children : children;
  const {
    attendanceSummary,
    averageScore,
    recentResults = [],
    latestReportCard,
    assignments = [],
    pendingAssignmentsCount = 0,
    subjects = [],
    announcements = [],
  } = data;

  const chartData = recentResults.map((r) => ({
    subject: r.subjectId?.code || r.subjectId?.name?.slice(0, 6) || 'SUB',
    score: r.totalScore,
  }));

  return (
    <PortalLayout
      title={`Welcome, ${data.parent?.fullName || 'Parent / Guardian'}`}
      breadcrumb="Parent Portal / Dashboard"
    >
      <div className="space-y-6">
        <WardSelectorBar
          childrenList={wardList}
          activeWard={ward}
          onSelectWard={setActiveWardId}
          rightContent={
            ward && (
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/portal/parent/report-cards"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Official Report Card
                </Link>
                <Link
                  to="/portal/parent/results"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Subject Breakdown
                </Link>
              </div>
            )
          }
        />

        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Ward Attendance Rate</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {attendanceSummary?.percentage ?? 100}%
            </p>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">
              {attendanceSummary?.present || 0} present of {attendanceSummary?.totalDays || 0} days
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Published Term Average</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">{averageScore}%</p>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">{recentResults.length} published subjects</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Class Standing</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {latestReportCard?.classPosition
                ? `#${latestReportCard.classPosition}`
                : latestReportCard
                ? 'Ready'
                : '—'}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              {latestReportCard?.classSize
                ? `Out of ${latestReportCard.classSize} students`
                : 'Published report card status'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Pending Homework</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {pendingAssignmentsCount}
            </p>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">{subjects.length} enrolled subjects</p>
          </div>
        </section>

        {/* Chart + Side Queues */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-serif text-lg font-bold text-slate-900">
                  Academic Performance by Subject
                </h3>
                <p className="text-xs text-slate-500">
                  {ward?.fullName ? `${ward.fullName} · ` : ''}Published total scores out of 100
                </p>
              </div>
              <Link to="/portal/parent/results" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                Full Breakdown &rarr;
              </Link>
            </div>
            {chartData.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-slate-500">
                Published subject results will chart here once released by the school.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#CBD5E1',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="score" fill="#0A5C36" radius={[4, 4, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Assignments Overview */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-lg font-bold text-slate-900">Homework &amp; Assignments</h3>
                <Link to="/portal/parent/academics" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                  View All
                </Link>
              </div>
              {assignments.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">No active assignments posted for this class.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {assignments.slice(0, 4).map((a) => (
                    <div key={a._id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{a.title}</p>
                        <p className="text-xs text-slate-500">
                          {a.subjectId?.name} · Due {a.dueDate}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          a.mySubmission?.status === 'graded'
                            ? 'text-emerald-700'
                            : a.mySubmission
                            ? 'text-[#0A5C36]'
                            : 'text-amber-700'
                        }`}
                      >
                        {a.mySubmission?.status === 'graded'
                          ? `${a.mySubmission.score}/${a.maxScore}`
                          : a.mySubmission
                          ? 'Submitted'
                          : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Links */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="font-serif text-lg font-bold text-slate-900 mb-3">Parent Quick Access</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  { to: '/portal/parent/attendance', label: 'Attendance Log', icon: Calendar },
                  { to: '/portal/parent/results', label: 'Classified Results', icon: FileSpreadsheet },
                  { to: '/portal/parent/report-cards', label: 'Report Cards PDF', icon: FileText },
                  { to: '/portal/parent/academics', label: 'Subjects & Timetable', icon: BookOpen },
                ].map((q) => {
                  const Icon = q.icon;
                  return (
                    <Link
                      key={q.to}
                      to={q.to}
                      className="flex items-center gap-2 p-3 border border-slate-200 rounded-md hover:bg-[#F3F8F4] font-medium text-slate-800 transition-colors"
                    >
                      <Icon className="w-4 h-4 text-[#0A5C36] shrink-0" />
                      <span className="truncate text-xs">{q.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Announcements */}
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-lg font-bold text-slate-900">School &amp; PTA Announcements</h3>
            <Link to="/portal/announcements" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
              View All
            </Link>
          </div>
          {announcements.length === 0 ? (
            <p className="text-sm text-slate-500">No recent announcements posted.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.map((ann) => (
                <div key={ann._id} className="py-3">
                  <p className="text-xs text-slate-500 capitalize">
                    {ann.category} {ann.eventDate ? `· ${ann.eventDate}` : ''}
                    {ann.location ? ` · ${ann.location}` : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{ann.title}</p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ann.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
