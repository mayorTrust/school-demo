import { useState } from 'react';
import { CheckCircle2, Search, Upload } from 'lucide-react';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import api from '../../services/api.js';

const NIGERIAN_STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT (Abuja)', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

export default function AdmissionsPage() {
  const [form, setForm] = useState({
    applicantName: '',
    dateOfBirth: '',
    gender: 'Female',
    applyingClass: 'JSS 1',
    guardianName: '',
    guardianEmail: '',
    guardianPhone: '',
        previousSchool: '',
    stateOfOrigin: '',
    statement: '',
  });
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState(null);
  const [formError, setFormError] = useState('');

  const [trackRef, setTrackRef] = useState('');
  const [trackResult, setTrackResult] = useState(null);
  const [trackError, setTrackError] = useState('');
  const [tracking, setTracking] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('document', file);

      const { data } = await api.post('/public/admissions/apply', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSubmittedRef(data);
      setTrackRef(data.applicationNumber);
    } catch (err) {
      setFormError(err.response?.data?.error || 'Unable to submit application. Please check all required fields.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e) => {
    e.preventDefault();
    if (!trackRef.trim()) return;
    setTracking(true);
    setTrackError('');
    setTrackResult(null);
    try {
      const { data } = await api.get(`/public/admissions/status/${encodeURIComponent(trackRef.trim())}`);
      setTrackResult(data);
    } catch (err) {
      setTrackError(err.response?.data?.error || 'Application reference not found.');
    } finally {
      setTracking(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        <section className="bg-[#0A5C36] text-white py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-[#D4AF6A] uppercase tracking-wider">Admissions</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">
              Join Crestview Academy
            </h1>
            <p className="mt-4 text-slate-300 max-w-2xl text-base leading-relaxed">
              Applications are open for JSS 1–3 and SSS 1–3. Complete the online application below, upload your child&rsquo;s
              last report card, and track the status of your application at any time.
            </p>
          </div>
        </section>

        {/* Requirements & Status Tracker */}
        <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="border border-slate-200 rounded-lg p-6 bg-[#F3F8F4]">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">Admission Requirements</h2>
              <ul className="mt-4 space-y-3 text-sm text-slate-700 leading-relaxed">
                <li>1. Completed online application form.</li>
                <li>2. Last report card from the previous school (JSS 1 applicants: primary school result or First School Leaving Certificate).</li>
                <li>3. Copy of birth certificate or age declaration.</li>
                <li>4. Entrance examination in English Language, Mathematics and General Paper (aptitude).</li>
                <li>5. Interview with the student and parent or guardian.</li>
                <li>6. Transfer certificate (for students coming from another school) and two recent passport photographs, to be submitted at the school office.</li>
              </ul>
            </div>

            {/* Application Status Tracker */}
            <div className="border border-slate-200 rounded-lg p-6 bg-white">
              <h2 className="font-serif text-xl font-bold text-[#0A5C36]">Track Application Status</h2>
              <p className="text-xs text-slate-500 mt-1">
                Enter your reference number (e.g. ADM-2026-1024) to check review progress.
              </p>
              <form onSubmit={handleTrack} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value)}
                  placeholder="ADM-2026-XXXX"
                  className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                />
                <button
                  type="submit"
                  disabled={tracking}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md disabled:opacity-60"
                >
                  <Search className="w-4 h-4" />
                  Check
                </button>
              </form>

              {trackError && <p className="mt-3 text-xs text-rose-700">{trackError}</p>}

              {trackResult && (
                <div className="mt-4 p-4 bg-[#F3F8F4] border border-slate-200 rounded-md text-sm space-y-1">
                  <p className="font-mono text-xs text-slate-500">{trackResult.applicationNumber}</p>
                  <p className="font-semibold text-slate-900">{trackResult.applicantName}</p>
                  <p className="text-slate-600">Applying for: {trackResult.applyingClass}</p>
                  <p className="text-slate-800 pt-1">
                    Current Status:{' '}
                    <span className="font-semibold uppercase text-[#0A5C36]">{trackResult.status.replace('_', ' ')}</span>
                  </p>
                  {trackResult.notes && <p className="text-xs text-slate-600 pt-1">Notes: {trackResult.notes}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Online Application Form */}
          <div className="lg:col-span-7">
            <div className="border border-slate-200 rounded-lg p-6 sm:p-8 bg-white">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">Online Admission Application</h2>
              <p className="text-sm text-slate-600 mt-1">
                Submit student details and supporting academic records directly to our admissions office.
              </p>

              {submittedRef ? (
                <div className="mt-6 p-6 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                    <CheckCircle2 className="w-5 h-5" />
                    Application Submitted Successfully
                  </div>
                  <p className="text-sm text-emerald-900">
                    Reference Number:{' '}
                    <span className="font-mono font-bold">{submittedRef.applicationNumber}</span>
                  </p>
                  <p className="text-xs text-emerald-800">
                    Save this reference number to track your admission status using the tracker on this page.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedRef(null)}
                    className="mt-2 px-4 py-2 text-xs font-semibold bg-white border border-emerald-300 text-emerald-900 rounded-md"
                  >
                    Submit Another Application
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  {formError && (
                    <div className="p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Student Full Name *</label>
                      <input
                        type="text"
                        required
                        value={form.applicantName}
                        onChange={(e) => setForm({ ...form, applicantName: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth *</label>
                      <input
                        type="date"
                        required
                        value={form.dateOfBirth}
                        onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Applying Class *</label>
                      <select
                        value={form.applyingClass}
                        onChange={(e) => setForm({ ...form, applyingClass: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      >
                        {['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                      <select
                        value={form.gender}
                        onChange={(e) => setForm({ ...form, gender: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Parent / Guardian Name *</label>
                      <input
                        type="text"
                        required
                        value={form.guardianName}
                        onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Phone *</label>
                      <input
                        type="tel"
                        required
                        value={form.guardianPhone}
                        onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Email *</label>
                      <input
                        type="email"
                        required
                        value={form.guardianEmail}
                        onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Previous School (if any)</label>
                      <input
                        type="text"
                        value={form.previousSchool}
                        onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">State of Origin</label>
                    <select
                      value={form.stateOfOrigin}
                      onChange={(e) => setForm({ ...form, stateOfOrigin: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    >
                      <option value="">Select state</option>
                      {NIGERIAN_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Last Report Card or Birth Certificate (PDF, JPG, PNG · Max 5MB)
                    </label>
                    <label className="flex items-center gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-md cursor-pointer hover:bg-slate-50 text-sm text-slate-600">
                      <Upload className="w-4 h-4 text-slate-500" />
                      <span>{file ? file.name : 'Choose a file to attach (optional)'}</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Student Interests / Notes</label>
                    <textarea
                      rows={3}
                      value={form.statement}
                      onChange={(e) => setForm({ ...form, statement: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                      placeholder="Favourite subjects, clubs or sports, and whether you prefer boarding or day..."
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-md bg-[#0A5C36] hover:bg-[#0E7344] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Submitting Application...' : 'Submit Online Application'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
