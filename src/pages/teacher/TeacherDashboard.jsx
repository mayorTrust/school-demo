import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Calendar, ClipboardCheck, FileSpreadsheet } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function TeacherDashboard() {
  const [data, setData] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/teachers/dashboard'), api.get('/students')])
      .then(([dashRes, stuRes]) => {
        setData(dashRes.data);
        setStudents(stuRes.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <PortalLayout title="Teacher Dashboard" breadcrumb="Teacher Portal">
        <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </PortalLayout>
    );
  }

  const teacher = data?.teacher || {};
  const stats = data?.stats || {};

  return (
    <PortalLayout title={`Welcome, ${teacher.fullName || 'Teacher'}`} breadcrumb="Teacher Portal / Dashboard">
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">
              Staff ID: {teacher.staffId} · {teacher.department}
            </p>
            <h2 className="font-serif text-2xl font-bold text-[#0A5C36] mt-1">{teacher.fullName}</h2>
            <p className="text-sm text-slate-600 mt-1">
              Assigned Classes: {(teacher.assignedClasses || []).map((c) => c.name).join(', ') || 'None'} · Subjects:{' '}
              {(teacher.assignedSubjects || []).map((s) => s.name).join(', ') || 'None'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/portal/teacher/attendance"
              className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
            >
              Take Attendance
            </Link>
            <Link
              to="/portal/teacher/exams"
              className="px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-700 bg-white rounded-md hover:bg-slate-50"
            >
              Manage Exams
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Assigned Classes</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-1 tabular-nums">{stats.assignedClasses || 0}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Students Taught</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-1 tabular-nums">{stats.studentsCount || 0}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Pending Exam Marking</p>
            <p className="font-mono text-3xl font-bold text-amber-700 mt-1 tabular-nums">
              {stats.pendingExamMarking || 0}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <p className="text-xs text-slate-500">Ungraded Assignments</p>
            <p className="font-mono text-3xl font-bold text-[#0A5C36] mt-1 tabular-nums">
              {stats.pendingAssignments || 0}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h3 className="font-serif text-lg font-bold text-slate-900">Quick Actions</h3>
            <div className="grid grid-cols-1 gap-2.5 text-sm">
              {[
                { to: '/portal/teacher/attendance', label: 'Daily Class Attendance Register', icon: Calendar },
                { to: '/portal/teacher/exams', label: 'Create Exam / Mark Subjective Answers', icon: ClipboardCheck },
                { to: '/portal/teacher/results', label: 'Enter CA, Test & Exam Scores', icon: FileSpreadsheet },
                { to: '/portal/teacher/assignments', label: 'Assignments & Learning Materials', icon: BookOpen },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex items-center gap-3 p-3 border border-slate-200 rounded-md hover:bg-[#F3F8F4] font-medium text-slate-800"
                  >
                    <Icon className="w-4 h-4 text-[#0A5C36]" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-serif text-lg font-bold text-slate-900">My Assigned Students ({students.length})</h3>
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-6 font-semibold">Student ID</th>
                    <th className="py-2.5 px-4 font-semibold">Full Name</th>
                    <th className="py-2.5 px-6 font-semibold">Class</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.slice(0, 12).map((s) => (
                    <tr key={s._id}>
                      <td className="py-2.5 px-6 font-mono text-xs text-slate-600">{s.studentId}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{s.fullName}</td>
                      <td className="py-2.5 px-6 text-slate-600">
                        {s.classId?.name} {s.armId?.name || ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
