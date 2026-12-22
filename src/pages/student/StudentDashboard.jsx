import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, BookOpen, Calendar, ClipboardCheck, FileText, GraduationCap, Wallet } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';
import { formatNaira } from '../../utils/financeHelpers.js';

export default function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/students/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Unable to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <PortalLayout title="Student Dashboard" breadcrumb="Student Portal">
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
      <PortalLayout title="Student Dashboard" breadcrumb="Student Portal">
        <div className="p-6 bg-white border border-rose-200 rounded-lg text-sm text-rose-700">
          {error || 'Dashboard unavailable'}
        </div>
      </PortalLayout>
    );
  }

  const { student, attendanceSummary, averageScore, recentResults, upcomingExams, pendingAssignments, subjectsCount, announcements, financeSummary } = data;
  const chartData = recentResults.map((r) => ({
    subject: r.subjectId?.code || r.subjectId?.name?.slice(0, 6) || 'SUB',
    score: r.totalScore,
  }));

  return (
    <PortalLayout title={`Welcome back, ${student.fullName.split(' ')[0]}`} breadcrumb="Student Portal / Dashboard">
      <div className="space-y-6">
        {/* Profile Banner */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">
              ID: {student.studentId} · {student.classId?.name} {student.armId?.name || ''}
            </p>
            <h2 className="font-serif text-2xl font-bold text-[#0A5C36] mt-1">{student.fullName}</h2>
            <p className="text-sm text-slate-600 mt-1">
              {student.sessionId?.name || '2026/2027'} Academic Session · {student.currentTermId?.name || 'First Term'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/portal/student/report-cards"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              View Report Card
            </Link>
            <Link
              to="/portal/student/exams"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" />
              Take Online Exam
            </Link>
          </div>
        </section>

        {/* KPI Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Term Attendance Rate</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {attendanceSummary.percentage}%
            </p>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">
              {attendanceSummary.present} present of {attendanceSummary.totalDays} days
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Current Term Average</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">{averageScore}%</p>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">{recentResults.length} published subjects</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Available Exams &amp; Tests</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">{upcomingExams.length}</p>
            <Link to="/portal/student/exams" className="text-xs font-semibold text-[#0B7A4B] hover:underline mt-1 inline-block">
              Open Assessment Center &rarr;
            </Link>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs font-medium text-slate-500">Pending Assignments</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-2 tabular-nums">
              {pendingAssignments.length}
            </p>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">{subjectsCount} enrolled subjects</p>
          </div>
        </section>

        {/* Financial Summary Strip (Read-Only) */}
        {financeSummary && (
          <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-[#F3F8F4] border border-slate-200 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-[#0A5C36]" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">FEES &amp; PAYMENTS</p>
                <p className="text-sm text-slate-900 mt-0.5 font-mono tabular-nums">
                  Total Billed: <strong>{formatNaira(financeSummary.totalExpected)}</strong> · Paid:{' '}
                  <strong className="text-[#0A5C36]">{formatNaira(financeSummary.totalPaid)}</strong> · Balance:{' '}
                  <strong className={financeSummary.totalOutstanding > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                    {formatNaira(financeSummary.totalOutstanding)}
                  </strong>
                </p>
              </div>
            </div>
            <Link
              to="/portal/student/finances"
              className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              View Invoices &amp; Receipts &rarr;
            </Link>
          </section>
        )}

        {/* Chart + Action Queues */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-serif text-lg font-bold text-slate-900">Academic Performance by Subject</h3>
                <p className="text-xs text-slate-500">Published total scores out of 100</p>
              </div>
              <Link to="/portal/student/results" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                Full Breakdown
              </Link>
            </div>
            {chartData.length === 0 ? (
              <div className="h-60 flex items-center justify-center text-sm text-slate-500">
                Published subject results will chart here automatically.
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
            {/* Upcoming Exams */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-lg font-bold text-slate-900">Upcoming Assessments</h3>
                <Link to="/portal/student/exams" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                  All Exams
                </Link>
              </div>
              {upcomingExams.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">No pending examinations at the moment.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcomingExams.slice(0, 3).map((ex) => (
                    <div key={ex._id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{ex.title}</p>
                        <p className="text-xs text-slate-500">
                          {ex.subjectId?.name} · {ex.durationMinutes} mins
                        </p>
                      </div>
                      <Link
                        to={`/portal/student/exams/${ex._id}/take`}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#0A5C36] text-white rounded hover:bg-[#0E7344] shrink-0"
                      >
                        Start
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pending Assignments */}
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-lg font-bold text-slate-900">Pending Assignments</h3>
                <Link to="/portal/student/assignments" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                  View All
                </Link>
              </div>
              {pendingAssignments.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">All active assignments submitted.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pendingAssignments.slice(0, 3).map((a) => (
                    <div key={a._id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{a.title}</p>
                        <p className="text-xs text-slate-500">
                          {a.subjectId?.name} · Due {a.dueDate}
                        </p>
                      </div>
                      <Link
                        to="/portal/student/assignments"
                        className="text-xs font-semibold text-[#0B7A4B] hover:underline shrink-0"
                      >
                        Submit
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Quick Navigation + Announcements */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="font-serif text-lg font-bold text-slate-900 mb-4">Quick Access</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                { to: '/portal/student/subjects', label: 'My Subjects', icon: BookOpen },
                { to: '/portal/student/attendance', label: 'Attendance Log', icon: Calendar },
                { to: '/portal/student/materials', label: 'Study Materials', icon: GraduationCap },
                { to: '/portal/student/timetable', label: 'Class Timetable', icon: ArrowRight },
              ].map((q) => {
                const Icon = q.icon;
                return (
                  <Link
                    key={q.to}
                    to={q.to}
                    className="flex items-center gap-2.5 p-3 border border-slate-200 rounded-md hover:bg-[#F3F8F4] font-medium text-slate-800 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#0A5C36] shrink-0" />
                    <span className="truncate">{q.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-lg font-bold text-slate-900">Recent Announcements</h3>
              <Link to="/portal/announcements" className="text-xs font-semibold text-[#0B7A4B] hover:underline">
                View All
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {announcements.map((ann) => (
                <div key={ann._id} className="py-3">
                  <p className="text-xs text-slate-500 capitalize">
                    {ann.category} {ann.eventDate ? `· ${ann.eventDate}` : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{ann.title}</p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ann.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
