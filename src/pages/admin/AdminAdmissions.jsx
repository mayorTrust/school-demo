import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Mail } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function AdminAdmissions() {
  const [applications, setApplications] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [tab, setTab] = useState('applications');
  const [edits, setEdits] = useState({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/admissions');
      const apps = data.applications || [];
      setApplications(apps);
      setInquiries(data.inquiries || []);
      const map = {};
      for (const a of apps) {
        map[a._id] = { status: a.status, notes: a.notes || '' };
      }
      setEdits(map);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveApplication = async (id) => {
    const payload = edits[id];
    if (!payload) return;
    await api.put(`/admin/admissions/${id}`, payload);
    setMsg('Admission application status updated.');
    load();
  };

  const handleMarkResponded = async (id) => {
    await api.put(`/admin/inquiries/${id}`, { status: 'responded' });
    setMsg('Inquiry marked as responded.');
    load();
  };

  return (
    <PortalLayout title="Admissions & Inquiries" breadcrumb="Admin Console / Admissions">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex gap-1 p-1 bg-white border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setTab('applications')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded ${
                tab === 'applications' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admission Applications ({applications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('inquiries')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded ${
                tab === 'inquiries' ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Contact Inquiries ({inquiries.length})
            </button>
          </div>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        {loading ? (
          <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
        ) : tab === 'applications' ? (
          <div className="space-y-4">
            {applications.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
                No online admission applications submitted yet.
              </div>
            ) : (
              applications.map((app) => {
                const edit = edits[app._id] || { status: app.status, notes: app.notes || '' };
                return (
                  <article key={app._id} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-xs font-semibold text-[#B68D40]">
                          {app.applicationNumber} · Applying for {app.applyingClass}
                        </p>
                        <h2 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{app.applicantName}</h2>
                        <p className="text-xs text-slate-600 mt-1">
                          DOB: {app.dateOfBirth} · Gender: {app.gender} · State of Origin: {app.stateOfOrigin || 'N/A'} · Previous School: {app.previousSchool || 'N/A'}
                        </p>
                        <p className="text-xs text-slate-700 mt-1">
                          Guardian: <strong>{app.guardianName}</strong> · {app.guardianEmail} · {app.guardianPhone}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono text-slate-500">
                          {app.createdAt ? new Date(app.createdAt).toLocaleDateString() : ''}
                        </span>
                        {app.documentUrl && (
                          <div className="mt-2">
                            <a
                              href={app.documentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B7A4B] hover:underline"
                            >
                              View Document ({app.documentName || 'Attachment'}) <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    {app.statement && (
                      <p className="text-sm text-slate-700 bg-[#F3F8F4] border border-slate-200 rounded p-3">
                        {app.statement}
                      </p>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-100">
                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Decision Status</label>
                        <select
                          value={edit.status}
                          onChange={(e) =>
                            setEdits((p) => ({ ...p, [app._id]: { ...edit, status: e.target.value } }))
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                        >
                          <option value="pending">Pending Review</option>
                          <option value="under_review">Under Review</option>
                          <option value="accepted">Accepted</option>
                          <option value="waitlisted">Waitlisted</option>
                          <option value="declined">Declined</option>
                        </select>
                      </div>
                      <div className="md:col-span-7">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Admissions Office Notes (Visible on Reference Lookup)
                        </label>
                        <input
                          type="text"
                          value={edit.notes}
                          onChange={(e) =>
                            setEdits((p) => ({ ...p, [app._id]: { ...edit, notes: e.target.value } }))
                          }
                          placeholder="e.g. Entrance assessment scheduled for Friday 9:00 AM"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          onClick={() => handleSaveApplication(app._id)}
                          className="w-full px-4 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
                        >
                          Save Update
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            {inquiries.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No contact inquiries received yet.</p>
            ) : (
              inquiries.map((inq) => (
                <div key={inq._id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Mail className="w-3.5 h-3.5" />
                      <span className="font-semibold text-slate-900">{inq.name}</span>
                      <span>({inq.email}{inq.phone ? ` · ${inq.phone}` : ''})</span>
                      <span className="font-mono">
                        {inq.createdAt ? new Date(inq.createdAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <h3 className="font-semibold text-slate-900">{inq.subject}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{inq.message}</p>
                  </div>
                  <div className="shrink-0">
                    {inq.status === 'responded' ? (
                      <span className="text-xs font-semibold text-emerald-700">Responded</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMarkResponded(inq._id)}
                        className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                      >
                        Mark Responded
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
