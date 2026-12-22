import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';
import { SchoolCrest } from '../../components/BrandMark.jsx';
import api from '../../services/api.js';
import { calculateAgeFromDob } from '../../utils/financeHelpers.js';

export default function PortalLoginPage() {
  const { user, login, registerStudent, demoLogin, bootstrapAdmin } = useAuth();
  const { config, classes, arms } = useSchool();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [bootstrapStatus, setBootstrapStatus] = useState({
    adminClaimed: true,
    demoSandboxEnabled: false,
  });
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [claimForm, setClaimForm] = useState({ fullName: '', email: '', password: '' });
  const [regForm, setRegForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    gender: 'Female',
    classId: '',
    armId: '',
    transportationOption: 'none',
    email: '',
    password: '',
    guardianName: '',
    guardianPhone: '',
  });

  useEffect(() => {
    if (user) {
      if (user.role === 'admin') navigate('/portal/admin', { replace: true });
      else if (user.role === 'teacher') navigate('/portal/teacher', { replace: true });
      else if (user.role === 'parent') navigate('/portal/parent', { replace: true });
      else navigate('/portal/student', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    api
      .get('/auth/bootstrap-status')
      .then(({ data }) => {
        setBootstrapStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (classes.length > 0 && !regForm.classId) {
      setRegForm((p) => ({ ...p, classId: String(classes[0]._id) }));
    }
  }, [classes, regForm.classId]);

  const redirectByRole = (role) => {
    if (role === 'admin') navigate('/portal/admin');
    else if (role === 'teacher') navigate('/portal/teacher');
    else if (role === 'parent') navigate('/portal/parent');
    else navigate('/portal/student');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await login(identifier, password);
      redirectByRole(data.user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (role) => {
    setSubmitting(true);
    setError('');
    try {
      const data = await demoLogin(role);
      redirectByRole(data.user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to enter demo sandbox');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAdmin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await bootstrapAdmin(claimForm);
      redirectByRole(data.user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to initialize administrator account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterStudent = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await registerStudent(regForm);
      redirectByRole(data.user.role);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to complete student registration');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F8F4] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-3">
            <SchoolCrest className="w-10 h-10" />
            <span className="font-serif text-2xl font-bold text-[#0A5C36]">{config.schoolName}</span>
          </Link>
          <h1 className="font-serif text-2xl font-bold text-slate-900 mt-4">Portal Sign In</h1>
          <p className="text-sm text-slate-600 mt-1">
            Sign in to the Student Portal, Parent Portal, Teachers’ Workspace, or School Administration.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">{error}</div>
          )}

          {showRegisterForm ? (
            <form onSubmit={handleRegisterStudent} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">Student Registration</h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowRegisterForm(false);
                    setError('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Back to Login
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">First Name</label>
                  <input
                    type="text"
                    required
                    value={regForm.firstName}
                    onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name</label>
                  <input
                    type="text"
                    required
                    value={regForm.lastName}
                    onChange={(e) => setRegForm({ ...regForm, lastName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date of Birth
                    {regForm.dateOfBirth && calculateAgeFromDob(regForm.dateOfBirth) !== null && (
                      <span className="ml-1.5 font-mono text-[#0A5C36] font-normal">
                        (Age {calculateAgeFromDob(regForm.dateOfBirth)})
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                    value={regForm.dateOfBirth}
                    onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={regForm.gender}
                    onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    required
                    value={regForm.classId}
                    onChange={(e) => setRegForm({ ...regForm, classId: e.target.value, armId: '' })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {classes.length === 0 && <option value="">Loading classes...</option>}
                    {classes.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Arm (Optional)</label>
                  <select
                    value={regForm.armId}
                    onChange={(e) => setRegForm({ ...regForm, armId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">Default / Unassigned</option>
                    {arms
                      .filter((a) => String(a.classId) === String(regForm.classId))
                      .map((a) => (
                        <option key={a._id} value={a._id}>Arm {a.name}</option>
                      ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transportation Option</label>
                <select
                  value={regForm.transportationOption}
                  onChange={(e) => setRegForm({ ...regForm, transportationOption: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="none">No Transport</option>
                  <option value="one_way">One-way School Bus</option>
                  <option value="two_way">Two-way School Bus</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Email</label>
                <input
                  type="email"
                  required
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min. 8 characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regForm.password}
                  onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Name</label>
                  <input
                    type="text"
                    value={regForm.guardianName}
                    onChange={(e) => setRegForm({ ...regForm, guardianName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Phone</label>
                  <input
                    type="tel"
                    value={regForm.guardianPhone}
                    onChange={(e) => setRegForm({ ...regForm, guardianPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting || !regForm.classId}
                className="w-full py-2.5 rounded-md bg-[#0A5C36] hover:bg-[#0E7344] text-white text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? 'Creating Account...' : 'Register Student Account'}
              </button>
            </form>
          ) : showClaimForm && !bootstrapStatus.adminClaimed ? (
            <form onSubmit={handleClaimAdmin} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">First-Run Administrator Setup</h2>
                <button
                  type="button"
                  onClick={() => setShowClaimForm(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Back to Login
                </button>
              </div>
              <p className="text-xs text-slate-600">
                Create your primary School Administrator credentials. This setup locks automatically once claimed.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={claimForm.fullName}
                  onChange={(e) => setClaimForm({ ...claimForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={claimForm.email}
                  onChange={(e) => setClaimForm({ ...claimForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min. 8 characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimForm.password}
                  onChange={(e) => setClaimForm({ ...claimForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-md bg-[#0A5C36] hover:bg-[#0E7344] text-white text-sm font-semibold"
              >
                {submitting ? 'Creating Account...' : 'Claim Administrator Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address or Student / Parent / Staff ID
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. CRV-2026-0142, PAR-2026-001, or school email"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-md bg-[#0A5C36] hover:bg-[#0E7344] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {submitting ? 'Signing In...' : 'Sign In to Portal'}
              </button>

              <div className="pt-2 text-center space-y-1.5">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRegisterForm(true);
                      setError('');
                    }}
                    className="text-xs font-semibold text-[#0A5C36] hover:underline"
                  >
                    New student? Create a student account &rarr;
                  </button>
                </div>
                {!bootstrapStatus.adminClaimed && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowClaimForm(true)}
                      className="text-xs font-semibold text-[#0B7A4B] hover:underline"
                    >
                      First-run setup: Initialize Administrator Account
                    </button>
                  </div>
                )}
              </div>
            </form>
          )}

          {bootstrapStatus.demoSandboxEnabled && (
            <div className="pt-5 border-t border-slate-200 space-y-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">Development Demo Sandbox</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Explore pre-populated demo records without affecting production accounts.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemo('student')}
                  className="flex items-center justify-between px-3.5 py-2.5 text-left border border-slate-200 rounded-md hover:bg-[#F3F8F4] transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                    <GraduationCap className="w-4 h-4 text-[#0A5C36]" />
                    Student Portal Demo (Amara Nwosu · SSS 2 A)
                  </span>
                  <span className="text-xs font-semibold text-[#0B7A4B]">Enter &rarr;</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemo('parent')}
                  className="flex items-center justify-between px-3.5 py-2.5 text-left border border-slate-200 rounded-md hover:bg-[#F3F8F4] transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                    <Users className="w-4 h-4 text-[#0A5C36]" />
                    Parent Portal Demo (Mrs. Ngozi Nwosu)
                  </span>
                  <span className="text-xs font-semibold text-[#0B7A4B]">Enter &rarr;</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemo('teacher')}
                  className="flex items-center justify-between px-3.5 py-2.5 text-left border border-slate-200 rounded-md hover:bg-[#F3F8F4] transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                    <BookOpen className="w-4 h-4 text-[#0A5C36]" />
                    Teacher Portal Demo (Mr. Daniel Okafor)
                  </span>
                  <span className="text-xs font-semibold text-[#0B7A4B]">Enter &rarr;</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemo('admin')}
                  className="flex items-center justify-between px-3.5 py-2.5 text-left border border-slate-200 rounded-md hover:bg-[#F3F8F4] transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-[#0A5C36]" />
                    School Administration Demo
                  </span>
                  <span className="text-xs font-semibold text-[#0B7A4B]">Enter &rarr;</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-900 underline">
            Return to {config.schoolName} Homepage
          </Link>
        </p>
      </div>
    </div>
  );
}
