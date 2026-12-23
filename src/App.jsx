import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { FinanceProvider } from './context/FinanceContext.jsx';
import { SchoolProvider } from './context/SchoolContext.jsx';

import HomePage from './pages/public/HomePage.jsx';
import AboutPage from './pages/public/AboutPage.jsx';
import AcademicsPage from './pages/public/AcademicsPage.jsx';
import AdmissionsPage from './pages/public/AdmissionsPage.jsx';
import SchoolLifePage from './pages/public/SchoolLifePage.jsx';
import NewsEventsPage from './pages/public/NewsEventsPage.jsx';
import ContactPage from './pages/public/ContactPage.jsx';

import PortalLoginPage from './pages/auth/PortalLoginPage.jsx';

import StudentDashboard from './pages/student/StudentDashboard.jsx';
import StudentProfile from './pages/student/StudentProfile.jsx';
import StudentSubjects from './pages/student/StudentSubjects.jsx';
import StudentAttendance from './pages/student/StudentAttendance.jsx';
import StudentResults from './pages/student/StudentResults.jsx';
import StudentReportCards from './pages/student/StudentReportCards.jsx';
import StudentFinances from './pages/student/StudentFinances.jsx';
import StudentExams from './pages/student/StudentExams.jsx';
import StudentExamRunner from './pages/student/StudentExamRunner.jsx';
import StudentAssignments from './pages/student/StudentAssignments.jsx';
import StudentMaterials from './pages/student/StudentMaterials.jsx';
import StudentTimetable from './pages/student/StudentTimetable.jsx';

import TeacherDashboard from './pages/teacher/TeacherDashboard.jsx';
import TeacherAttendance from './pages/teacher/TeacherAttendance.jsx';
import TeacherExams from './pages/teacher/TeacherExams.jsx';
import TeacherResults from './pages/teacher/TeacherResults.jsx';
import TeacherAssignments from './pages/teacher/TeacherAssignments.jsx';

import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminStudents from './pages/admin/AdminStudents.jsx';
import AdminParents from './pages/admin/AdminParents.jsx';
import AdminTeachers from './pages/admin/AdminTeachers.jsx';
import AdminAcademics from './pages/admin/AdminAcademics.jsx';
import AdminResultsAndReports from './pages/admin/AdminResultsAndReports.jsx';
import AdminAdmissions from './pages/admin/AdminAdmissions.jsx';
import AdminSettings from './pages/admin/AdminSettings.jsx';

import FinanceOverview from './pages/admin/finance/FinanceOverview.jsx';
import FinanceStudentRegistration from './pages/admin/finance/FinanceStudentRegistration.jsx';
import FinanceFeeStructure from './pages/admin/finance/FinanceFeeStructure.jsx';
import FinanceTransportation from './pages/admin/finance/FinanceTransportation.jsx';
import FinanceStudents from './pages/admin/finance/FinanceStudents.jsx';
import FinancePayments from './pages/admin/finance/FinancePayments.jsx';
import FinanceInvoices from './pages/admin/finance/FinanceInvoices.jsx';
import FinanceReceipts from './pages/admin/finance/FinanceReceipts.jsx';
import FinanceReports from './pages/admin/finance/FinanceReports.jsx';

import ParentDashboard from './pages/parent/ParentDashboard.jsx';
import ParentAttendance from './pages/parent/ParentAttendance.jsx';
import ParentResults from './pages/parent/ParentResults.jsx';
import ParentReportCards from './pages/parent/ParentReportCards.jsx';
import ParentAcademics from './pages/parent/ParentAcademics.jsx';

import AnnouncementsPage from './pages/shared/AnnouncementsPage.jsx';

function RoleRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading Crestview Academy...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/portal/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const home =
      user.role === 'admin'
        ? '/portal/admin'
        : user.role === 'teacher'
        ? '/portal/teacher'
        : user.role === 'parent'
        ? '/portal/parent'
        : '/portal/student';
    return <Navigate to={home} replace />;
  }

  return children;
}

export default function App() {
  const routerBasename = window.location.pathname.startsWith('/school-demo') ? '/school-demo' : '/';
  return (
    <BrowserRouter basename={routerBasename}>
      <SchoolProvider>
        <AuthProvider>
          <FinanceProvider>
          <Routes>
            {/* Public Institutional Website */}
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/academics" element={<AcademicsPage />} />
            <Route path="/admissions" element={<AdmissionsPage />} />
            <Route path="/school-life" element={<SchoolLifePage />} />
            <Route path="/news" element={<NewsEventsPage />} />
            <Route path="/contact" element={<ContactPage />} />

            {/* Portal Sign In */}
            <Route path="/portal/login" element={<PortalLoginPage />} />

            {/* Student Portal */}
            <Route
              path="/portal/student"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/profile"
              element={
                <RoleRoute allowedRoles={['student', 'teacher', 'parent', 'admin']}>
                  <StudentProfile />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/subjects"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentSubjects />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/attendance"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentAttendance />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/results"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentResults />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/report-cards"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentReportCards />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/finances"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentFinances />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/exams"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentExams />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/exams/:examId/take"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentExamRunner />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/assignments"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentAssignments />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/materials"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentMaterials />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/student/timetable"
              element={
                <RoleRoute allowedRoles={['student']}>
                  <StudentTimetable />
                </RoleRoute>
              }
            />

            {/* Teacher Portal */}
            <Route
              path="/portal/teacher"
              element={
                <RoleRoute allowedRoles={['teacher', 'admin']}>
                  <TeacherDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/teacher/attendance"
              element={
                <RoleRoute allowedRoles={['teacher', 'admin']}>
                  <TeacherAttendance />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/teacher/exams"
              element={
                <RoleRoute allowedRoles={['teacher', 'admin']}>
                  <TeacherExams />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/teacher/results"
              element={
                <RoleRoute allowedRoles={['teacher', 'admin']}>
                  <TeacherResults />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/teacher/assignments"
              element={
                <RoleRoute allowedRoles={['teacher', 'admin']}>
                  <TeacherAssignments />
                </RoleRoute>
              }
            />

            {/* Administration Console */}
            <Route
              path="/portal/admin"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/students"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminStudents />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/parents"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminParents />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/teachers"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminTeachers />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/academics"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminAcademics />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/results"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminResultsAndReports />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/admissions"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminAdmissions />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/settings"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <AdminSettings />
                </RoleRoute>
              }
            />

            {/* School Management & Financial Management */}
            <Route
              path="/portal/admin/school/overview"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceOverview />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/registration"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceStudentRegistration />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/fees"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceFeeStructure />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/transportation"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceTransportation />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/students"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceStudents />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/payments"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinancePayments />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/invoices"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceInvoices />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/receipts"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceReceipts />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/admin/school/reports"
              element={
                <RoleRoute allowedRoles={['admin']}>
                  <FinanceReports />
                </RoleRoute>
              }
            />

            {/* Parent Portal */}
            <Route
              path="/portal/parent"
              element={
                <RoleRoute allowedRoles={['parent']}>
                  <ParentDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/parent/attendance"
              element={
                <RoleRoute allowedRoles={['parent']}>
                  <ParentAttendance />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/parent/results"
              element={
                <RoleRoute allowedRoles={['parent']}>
                  <ParentResults />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/parent/report-cards"
              element={
                <RoleRoute allowedRoles={['parent']}>
                  <ParentReportCards />
                </RoleRoute>
              }
            />
            <Route
              path="/portal/parent/academics"
              element={
                <RoleRoute allowedRoles={['parent']}>
                  <ParentAcademics />
                </RoleRoute>
              }
            />

            {/* Shared Portal Announcements */}
            <Route
              path="/portal/announcements"
              element={
                <RoleRoute allowedRoles={['student', 'teacher', 'parent', 'admin']}>
                  <AnnouncementsPage />
                </RoleRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </FinanceProvider>
        </AuthProvider>
      </SchoolProvider>
    </BrowserRouter>
  );
}
