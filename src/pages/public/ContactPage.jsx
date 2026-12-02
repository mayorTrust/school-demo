import { useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';
import api from '../../services/api.js';

export default function ContactPage() {
  const { config } = useSchool();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      await api.post('/public/contact', form);
      setSent(true);
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to send inquiry.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        <section className="bg-[#0A5C36] text-white py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-[#D4AF6A] uppercase tracking-wider">Contact</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">Get in Touch with the School Office</h1>
          </div>
        </section>

        <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="border border-slate-200 rounded-lg p-6 bg-[#F3F8F4] space-y-5">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">School Contacts</h2>
              <div className="flex items-start gap-3 text-sm">
                <MapPin className="w-4 h-4 text-[#0A5C36] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900">School Address</p>
                  <p className="text-slate-600 mt-0.5">{config.address}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 text-sm">
                <Phone className="w-4 h-4 text-[#0A5C36] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900">Telephone</p>
                  <p className="text-slate-600 mt-0.5">{config.phone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 text-sm">
                <Mail className="w-4 h-4 text-[#0A5C36] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900">Official Email</p>
                  <p className="text-slate-600 mt-0.5">{config.email}</p>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-6 bg-white space-y-3">
              <h3 className="font-serif text-lg font-bold text-[#0A5C36]">Visiting Hours &amp; Directions</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                The Main Gate and Admissions Reception are open Monday to Friday, 7:30 am to 3:30 pm. Visitors should sign
                in at the gate and report to the school secretary before going into the school.
              </p>
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(config.address || 'Crestview Academy')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B7A4B] hover:underline"
              >
                Open Directions in Maps &rarr;
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="border border-slate-200 rounded-lg p-6 sm:p-8 bg-white">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">Send an Inquiry</h2>
              <p className="text-sm text-slate-600 mt-1">
                Questions about admissions, transfers, the curriculum, or a school visit? Write directly to our team.
              </p>

              {sent && (
                <div className="mt-5 p-4 bg-emerald-50 border border-emerald-200 rounded-md flex items-center gap-2 text-sm text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Your message has been delivered to our administration office.
                </div>
              )}

              {error && (
                <div className="mt-5 p-4 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-800">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Subject *</label>
                    <input
                      type="text"
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
                  <textarea
                    rows={4}
                    required
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="px-6 py-2.5 rounded-md bg-[#0A5C36] hover:bg-[#0E7344] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {sending ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
