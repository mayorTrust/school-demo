import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, UserCheck, UserPlus, X } from 'lucide-react';
import PortalLayout from '../../../components/PortalLayout.jsx';
import FinancePeriodBar from '../../../components/FinancePeriodBar.jsx';
import PopupSelect from '../../../components/PopupSelect.jsx';
import { useFinancePeriods } from '../../../hooks/useFinancePeriods.js';
import api from '../../../services/api.js';
import {
  calculateAgeFromDob,
  enrollmentTypeBadge,
  formatEnrollmentType,
  formatNaira,
  formatTransport,
  normalizeEnrollmentType,
} from '../../../utils/financeHelpers.js';

const TRANSPORT_OPTIONS = [
  { value: 'none', label: 'No Transport' },
  { value: 'one_way', label: 'One-way Transport' },
  { value: 'two_way', label: 'Two-way Transport' },
];

const GENDER_OPTIONS = [
  { value: 'Female', label: 'Female' },
  { value: 'Male', label: 'Male' },
];

const ENROLLMENT_TYPE_OPTIONS = [
  { value: 'preexisting', label: 'Preexisting' },
  { value: 'newly_enrolled', label: 'Newly Enrolled' },
];

export default function FinanceStudentRegistration() {
  const periods = useFinancePeriods();
  const [enrollmentType, setEnrollmentType] = useState('newly_enrolled');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    studentId: '',
    dateOfBirth: '',
    gender: 'Female',
    classId: '',
    armId: '',
    transportationOption: 'none',
    admissionDate: new Date().toISOString().slice(0, 10),
    guardianName: '',
    guardianPhone: '',
  });

  const [students, setStudents] = useState([]);
  const [feeStructures, setFeeStructures] = useState([]);
  const [transportConfig, setTransportConfig] = useState(null);
  const [listFilterType, setListFilterType] = useState('');
  const [listFilterClass, setListFilterClass] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (periods.classes[0] && !form.classId) {
      setForm((p) => ({ ...p, classId: String(periods.classes[0]._id) }));
    }
  }, [periods.classes, form.classId]);

  const loadData = useCallback(async () => {
    if (!periods.ready) return;
    const reqId = ++reqIdRef.current;
    setRefreshing(true);
    setErr('');
    try {
      const params = new URLSearchParams();
      if (periods.sessionId) params.set('sessionId', periods.sessionId);
      if (periods.termId) params.set('termId', periods.termId);

      const [stuRes, fsRes, trRes] = await Promise.all([
        api.get('/students'),
        api.get(`/finance/fee-structures?${params.toString()}&status=active`),
        api.get(`/finance/transportation?${params.toString()}`),
      ]);
      if (reqId !== reqIdRef.current) return;
      setStudents(
        (stuRes.data || []).map((s) => ({
          ...s,
          enrollmentType: normalizeEnrollmentType(s.enrollmentType),
        }))
      );
      setFeeStructures(
        (fsRes.data || []).map((fs) => ({
          ...fs,
          studentType: normalizeEnrollmentType(fs.studentType),
        }))
      );
      setTransportConfig(trRes.data?.config || null);
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      setErr(e.response?.data?.error || 'Unable to load registration data.');
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [periods.ready, periods.sessionId, periods.termId, periods.dataVersion]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const classOptions = useMemo(
    () => periods.classes.map((c) => ({ value: String(c._id), label: c.name })),
    [periods.classes]
  );

  const armOptions = useMemo(() => {
    const filtered = periods.arms.filter((a) => String(a.classId) === String(form.classId));
    return [
      { value: '', label: 'Select Arm (Optional)' },
      ...filtered.map((a) => ({ value: String(a._id), label: `Arm ${a.name}` })),
    ];
  }, [periods.arms, form.classId]);

  // Active fee structure preview for selected class + enrollmentType
  const matchedFeeStructure = useMemo(() => {
    if (!form.classId) return null;
    return (
      feeStructures.find(
        (fs) =>
          String(fs.classId?._id || fs.classId) === String(form.classId) &&
          normalizeEnrollmentType(fs.studentType) === enrollmentType &&
          fs.status === 'active'
      ) || null
    );
  }, [feeStructures, form.classId, enrollmentType]);

  const transportFeePreview = useMemo(() => {
    if (!transportConfig) return 0;
    if (form.transportationOption === 'one_way') return Number(transportConfig.oneWayAmount || 0);
    if (form.transportationOption === 'two_way') return Number(transportConfig.twoWayAmount || 0);
    return 0;
  }, [transportConfig, form.transportationOption]);

  const feeSubtotalPreview = Number(matchedFeeStructure?.subtotal || 0);
  const grandTotalPreview = feeSubtotalPreview + transportFeePreview;

  const counts = useMemo(() => {
    const preexisting = students.filter((s) => s.enrollmentType === 'preexisting').length;
    const newly = students.filter((s) => s.enrollmentType === 'newly_enrolled').length;
    return { all: students.length, preexisting, newly };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (listFilterType && s.enrollmentType !== listFilterType) return false;
      if (listFilterClass && String(s.classId?._id || s.classId) !== String(listFilterClass)) return false;
      if (!q) return true;
      const name = (s.fullName || '').toLowerCase();
      const code = (s.studentId || '').toLowerCase();
      const email = (s.email || '').toLowerCase();
      const cls = (s.classId?.name || '').toLowerCase();
      return name.includes(q) || code.includes(q) || email.includes(q) || cls.includes(q);
    });
  }, [students, listFilterType, listFilterClass, search]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const { data } = await api.post('/students', {
        ...form,
        enrollmentType,
      });
      setForm((p) => ({
        ...p,
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        studentId: '',
        dateOfBirth: '',
        transportationOption: 'none',
        guardianName: '',
        guardianPhone: '',
      }));
      const invNote = data?.generatedInvoice
        ? ` Invoice ${data.generatedInvoice.invoiceNumber} generated (${formatNaira(
            data.generatedInvoice.totalExpected
          )}).`
        : '';
      setMsg(
        `${formatEnrollmentType(enrollmentType)} student ${data.fullName} (${data.studentId}) registered.${invNote}`
      );
      periods.invalidateFinance({ refreshMeta: true });
      loadData();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to register student.');
    } finally {
      setSaving(false);
    }
  };

  const handleEnrollmentTypeChange = async (student, nextType) => {
    setMsg('');
    setErr('');
    try {
      await api.put(`/students/${student._id}`, {
        enrollmentType: nextType,
        sessionId: periods.sessionId,
        termId: periods.termId,
        refreshInvoice: true,
      });
      setMsg(`Updated ${student.fullName} to ${formatEnrollmentType(nextType)} student.`);
      periods.invalidateFinance({ refreshMeta: true });
      loadData();
    } catch (e) {
      setErr(e.response?.data?.error || 'Unable to update student enrollment type.');
    }
  };

  const selectedClassName =
    periods.classes.find((c) => String(c._id) === String(form.classId))?.name || 'Selected Class';

  return (
    <PortalLayout title="Student Registration" breadcrumb="School Management / Student Registration">
      <div className="space-y-6">
        <FinancePeriodBar
          sessions={periods.sessions}
          terms={periods.terms}
          sessionId={periods.sessionId}
          termId={periods.termId}
          onSessionChange={periods.setSessionId}
          onTermChange={periods.setTermId}
          onRefresh={loadData}
          refreshing={refreshing}
        />

        {/* Enrollment Type Selection Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setEnrollmentType('newly_enrolled')}
            className={`text-left p-5 rounded-lg border transition-all ${
              enrollmentType === 'newly_enrolled'
                ? 'bg-white border-[#B68D40] ring-2 ring-[#B68D40]/20 shadow-sm'
                : 'bg-white/80 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#8A651D]">
                <UserPlus className="w-4 h-4" /> Register Newly Enrolled Student
              </span>
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200">
                {counts.newly} registered
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Billed using the class’s active <strong>Newly Enrolled Fee Schedule</strong> (Uniform, Textbooks, Notebooks, Registration Levy, Tuition + any custom fees).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setEnrollmentType('preexisting')}
            className={`text-left p-5 rounded-lg border transition-all ${
              enrollmentType === 'preexisting'
                ? 'bg-white border-[#0A5C36] ring-2 ring-[#0A5C36]/15 shadow-sm'
                : 'bg-white/80 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0A5C36]">
                <UserCheck className="w-4 h-4" /> Register Preexisting Student
              </span>
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                {counts.preexisting} registered
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              Billed using the class’s active <strong>Preexisting Fee Schedule</strong> (Exam Fees, CA Fee, Tuition Fees + any custom fees).
            </p>
          </button>
        </section>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}
        {err && <div className="p-3 bg-rose-50 border border-rose-200 rounded text-sm text-rose-800">{err}</div>}

        {/* Registration Form + Live Fee & Total Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleRegister}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0A5C36]">
                  {enrollmentType === 'newly_enrolled'
                    ? 'Newly Enrolled Student Registration'
                    : 'Preexisting Student Registration'}
                </h2>
                <p className="text-xs text-slate-500">
                  Creates the student portal account, assigns class &amp; transport, and automatically generates the matching term invoice.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 text-xs font-semibold rounded border ${enrollmentTypeBadge(
                  enrollmentType
                )}`}
              >
                {formatEnrollmentType(enrollmentType)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">First Name</label>
                <input
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  placeholder="First Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Last Name</label>
                <input
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  placeholder="Last Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Student Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="student@crestview.sch.ng"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Initial Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Admission / Student ID (Optional)
                </label>
                <input
                  type="text"
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth</label>
                <input
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
                {form.dateOfBirth && calculateAgeFromDob(form.dateOfBirth) !== null && (
                  <span className="text-[11px] font-mono text-[#0A5C36] mt-0.5 block">
                    Age: {calculateAgeFromDob(form.dateOfBirth)} yrs
                  </span>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
                <PopupSelect
                  ariaLabel="Gender"
                  options={GENDER_OPTIONS}
                  value={form.gender}
                  onChange={(val) => setForm({ ...form, gender: val })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Class</label>
                <PopupSelect
                  ariaLabel="Student Class"
                  options={classOptions}
                  value={form.classId}
                  placeholder="Select class"
                  onChange={(val) => setForm({ ...form, classId: val, armId: '' })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Class Arm</label>
                <PopupSelect
                  ariaLabel="Student Arm"
                  options={armOptions}
                  value={form.armId}
                  placeholder="Select arm"
                  onChange={(val) => setForm({ ...form, armId: val })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Transportation Option</label>
                <PopupSelect
                  ariaLabel="Transportation Option"
                  options={TRANSPORT_OPTIONS}
                  value={form.transportationOption}
                  onChange={(val) => setForm({ ...form, transportationOption: val })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Admission Date</label>
                <input
                  type="date"
                  value={form.admissionDate}
                  onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Guardian Name</label>
                <input
                  type="text"
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                  placeholder="Parent / Guardian Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Guardian Phone</label>
                <input
                  type="tel"
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  placeholder="+234..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || !form.classId}
              className="px-5 py-2.5 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-50"
            >
              {saving
                ? 'Registering Student...'
                : enrollmentType === 'newly_enrolled'
                ? 'Register Newly Enrolled Student'
                : 'Register Preexisting Student'}
            </button>
          </form>

          {/* Live Applicable Fee Breakdown & Grand Total Preview */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Applicable Fee Preview
              </p>
              <h3 className="font-serif text-base font-bold text-[#0A5C36] mt-0.5">
                {selectedClassName} · {formatEnrollmentType(enrollmentType)}
              </h3>
            </div>

            {!matchedFeeStructure ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 space-y-2">
                <p>
                  No active <strong>{formatEnrollmentType(enrollmentType)}</strong> fee structure is set for{' '}
                  <strong>{selectedClassName}</strong> in this term yet.
                </p>
                <Link
                  to="/portal/admin/school/fees"
                  className="inline-block font-semibold text-[#0A5C36] hover:underline"
                >
                  Configure Fee Structure →
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm">
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
                  {(matchedFeeStructure.items || []).map((item, idx) => (
                    <div key={item.id || idx} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700">{item.name}</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatNaira(item.amount)}
                      </span>
                    </div>
                  ))}
                  {transportFeePreview > 0 && (
                    <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-slate-50">
                      <span className="text-slate-700">
                        Transportation ({formatTransport(form.transportationOption)})
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatNaira(transportFeePreview)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 bg-[#F3F8F4] border border-[#0A5C36]/25 rounded-md space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Fees Subtotal</span>
                    <span className="font-mono tabular-nums">{formatNaira(feeSubtotalPreview)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Transportation ({formatTransport(form.transportationOption)})</span>
                    <span className="font-mono tabular-nums">{formatNaira(transportFeePreview)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-300 flex justify-between items-baseline">
                    <span className="text-sm font-bold text-slate-900">Grand Total</span>
                    <span className="font-mono text-lg font-bold text-[#0A5C36] tabular-nums">
                      {formatNaira(grandTotalPreview)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* Registered Students Directory by Enrollment Type */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-bold text-slate-900">Registered Students</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, ID or class..."
                  className="w-full pl-9 pr-8 py-2 text-sm border border-slate-300 rounded-md min-h-[38px]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear student search"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="w-full sm:w-40">
                <PopupSelect
                  ariaLabel="Filter registered students by class"
                  options={[{ value: '', label: 'All Classes' }, ...classOptions]}
                  value={listFilterClass}
                  onChange={setListFilterClass}
                />
              </div>
              <div className="inline-flex gap-1 p-1 bg-[#F3F8F4] border border-slate-200 rounded-md">
                {[
                  { key: '', label: `All (${counts.all})` },
                  { key: 'preexisting', label: `Preexisting (${counts.preexisting})` },
                  { key: 'newly_enrolled', label: `Newly Enrolled (${counts.newly})` },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setListFilterType(t.key)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded ${
                      listFilterType === t.key ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-6 font-semibold">Admission No.</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Class &amp; Arm</th>
                  <th className="py-3 px-4 font-semibold">Transport</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-6 font-semibold text-right">Change Category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading && students.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-sm text-slate-500">
                      Loading registered students...
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-sm text-slate-500">
                      No matching students found.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s._id}>
                      <td className="py-3 px-6 font-mono text-xs text-slate-600">{s.studentId}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{s.fullName}</span>
                        <span className="block text-xs text-slate-500">
                          {s.email} · Age {calculateAgeFromDob(s.dateOfBirth, s.age) ?? '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {s.classId?.name} {s.armId?.name || ''}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {formatTransport(s.transportationOption)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${enrollmentTypeBadge(
                            s.enrollmentType
                          )}`}
                        >
                          {formatEnrollmentType(s.enrollmentType)}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-right">
                        <div className="inline-block w-40">
                          <PopupSelect
                            size="sm"
                            ariaLabel={`Change enrollment type for ${s.fullName}`}
                            options={ENROLLMENT_TYPE_OPTIONS}
                            value={s.enrollmentType}
                            menuMinWidth={165}
                            onChange={(nextType) => handleEnrollmentTypeChange(s, nextType)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PortalLayout>
  );
}
