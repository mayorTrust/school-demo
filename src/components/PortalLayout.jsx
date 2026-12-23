import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Bus,
  Calendar,
  CheckCheck,
  ClipboardCheck,
  CreditCard,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Receipt,
  Settings,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSchool } from '../context/SchoolContext.jsx';
import { SchoolCrest } from './BrandMark.jsx';

const NAV_BY_ROLE = {
  student: [
    { to: '/portal/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/portal/student/profile', label: 'My Profile', icon: UserCheck },
    { to: '/portal/student/subjects', label: 'My Subjects', icon: BookOpen },
    { to: '/portal/student/attendance', label: 'My Attendance', icon: Calendar },
    { to: '/portal/student/results', label: 'My Results', icon: FileSpreadsheet },
    { to: '/portal/student/report-cards', label: 'My Report Cards', icon: FileText },
    { to: '/portal/student/finances', label: 'Fees & Receipts', icon: Wallet },
    { to: '/portal/student/exams', label: 'Online Exams & Tests', icon: ClipboardCheck },
    { to: '/portal/student/assignments', label: 'Assignments', icon: GraduationCap },
    { to: '/portal/student/materials', label: 'Learning Materials', icon: BookOpen },
    { to: '/portal/student/timetable', label: 'Timetable', icon: Calendar },
    { to: '/portal/announcements', label: 'Announcements', icon: Megaphone },
  ],
  teacher: [
    { to: '/portal/teacher', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/portal/teacher/attendance', label: 'Class Attendance', icon: Calendar },
    { to: '/portal/teacher/exams', label: 'Exams & Marking', icon: ClipboardCheck },
    { to: '/portal/teacher/results', label: 'Scores & Results', icon: FileSpreadsheet },
    { to: '/portal/teacher/assignments', label: 'Assignments & Materials', icon: BookOpen },
    { to: '/portal/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/portal/student/profile', label: 'Account Settings', icon: Settings },
  ],
  parent: [
    { to: '/portal/parent', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/portal/parent/attendance', label: 'Ward Attendance', icon: Calendar },
    { to: '/portal/parent/results', label: 'Academic Results', icon: FileSpreadsheet },
    { to: '/portal/parent/report-cards', label: 'Report Cards', icon: FileText },
    { to: '/portal/parent/academics', label: 'Homework & Timetable', icon: BookOpen },
    { to: '/portal/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/portal/student/profile', label: 'Account Settings', icon: Settings },
  ],
  admin: [
    { to: '/portal/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/portal/admin/students', label: 'Students', icon: Users },
    { to: '/portal/admin/parents', label: 'Parents & Guardians', icon: UserCheck },
    { to: '/portal/admin/teachers', label: 'Teachers', icon: GraduationCap },
    { to: '/portal/admin/academics', label: 'Academics & Timetable', icon: BookOpen },
    { to: '/portal/admin/results', label: 'Results & Report Cards', icon: FileText },
    { to: '/portal/admin/admissions', label: 'Admissions & Inquiries', icon: ClipboardCheck },
    { to: '/portal/admin/settings', label: 'School & Grading Settings', icon: Settings },
    { to: '/portal/announcements', label: 'Announcements', icon: Megaphone },
  ],
};

const SCHOOL_MANAGEMENT_NAV = [
  { to: '/portal/admin/school/overview', label: 'Overview', icon: Wallet },
  { to: '/portal/admin/school/registration', label: 'Student Registration', icon: UserPlus },
  { to: '/portal/admin/school/fees', label: 'Fee Structure', icon: FileSpreadsheet },
  { to: '/portal/admin/school/transportation', label: 'Transportation', icon: Bus },
  { to: '/portal/admin/school/students', label: 'Students', icon: Users },
  { to: '/portal/admin/school/payments', label: 'Payments', icon: CreditCard },
  { to: '/portal/admin/school/invoices', label: 'Invoices', icon: FileText },
  { to: '/portal/admin/school/receipts', label: 'Receipts', icon: Receipt },
  { to: '/portal/admin/school/reports', label: 'Financial Reports', icon: FileBarChart2 },
];

export default function PortalLayout({ title, breadcrumb = 'Portal', children }) {
  const { user, profile, logout, notifications, unreadCount, markNotificationRead, markAllRead } = useAuth();
  const { config } = useSchool();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = NAV_BY_ROLE[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/portal/login');
  };

  return (
    <div className="min-h-screen bg-[#F3F8F4] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0A5C36] text-white border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <SchoolCrest className="w-8 h-8 shrink-0" />
          <Link to="/" className="font-serif text-base font-bold tracking-tight truncate text-white">
            {config.schoolName}
          </Link>
        </div>

        <div className="px-5 py-4 border-b border-white/10">
          <p className="text-xs text-slate-400">
            {user?.role === 'admin'
              ? 'School Administration'
              : user?.role === 'teacher'
              ? 'Teachers\u2019 Workspace'
              : user?.role === 'parent'
              ? 'Parent & Guardian Portal'
              : 'Student Portal'}
          </p>
          <p className="text-sm font-semibold text-white truncate mt-0.5">{user?.fullName}</p>
          <p className="text-xs font-mono text-[#D4AF6A] mt-0.5 truncate">
            {profile?.studentId || profile?.staffId || profile?.parentId || user?.email}
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
          {user?.role === 'admin' && (
            <div className="pt-4 mt-4 border-t border-white/10 space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#D4AF6A]">
                School Management
              </p>
              {SCHOOL_MANAGEMENT_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-white/15 text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1">
          <Link
            to="/"
            className="flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            Public School Website
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#0A5C36] text-white flex flex-col h-full">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <span className="font-serif text-base font-bold">{config.schoolName}</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="w-10 h-10 flex items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
                aria-label="Close sidebar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium ${
                        isActive ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              {user?.role === 'admin' && (
                <div className="pt-4 mt-4 border-t border-white/10 space-y-1">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#D4AF6A]">
                    School Management
                  </p>
                  {SCHOOL_MANAGEMENT_NAV.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium ${
                            isActive ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-slate-200 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden w-10 h-10 flex items-center justify-center rounded-md text-slate-700 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">{breadcrumb}</p>
              <h1 className="font-serif text-lg sm:text-xl font-bold text-slate-900 truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            {user?.isDemo && (
              <span className="hidden sm:inline-block text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
                Demo Sandbox
              </span>
            )}

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative w-10 h-10 flex items-center justify-center rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#0A5C36] text-white text-[11px] font-mono font-semibold rounded-full flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-lg z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">Notifications ({unreadCount} unread)</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0B7A4B] hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n._id}
                        type="button"
                        onClick={() => {
                          if (!n.isRead) markNotificationRead(n._id);
                          setNotifOpen(false);
                          if (n.link) navigate(n.link);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                          n.isRead ? 'bg-white' : 'bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-xs ${n.isRead ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>
                            {n.title}
                          </p>
                          {!n.isRead && (
                            <span className="text-[11px] font-medium text-[#0B7A4B] shrink-0">New</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
