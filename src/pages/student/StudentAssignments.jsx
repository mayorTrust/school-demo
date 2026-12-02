import { useEffect, useState } from 'react';
import { CheckCircle2, Upload } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function StudentAssignments() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [content, setContent] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');

  const loadAssignments = () => {
    api
      .get('/assignments')
      .then((res) => setAssignments(res.data || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAssignments();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeId) return;
    setSubmitting(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('assignmentId', activeId);
      fd.append('content', content);
      if (file) fd.append('file', file);
      await api.post('/submissions', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setActiveId(null);
      setContent('');
      setFile(null);
      setMsg('Assignment submitted successfully.');
      loadAssignments();
    } catch (err) {
      setMsg(err.response?.data?.error || 'Unable to submit assignment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalLayout title="Assignments & Homework" breadcrumb="Student Portal / Assignments">
      <div className="space-y-6">
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        {loading ? (
          <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
        ) : assignments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
            No assignments posted for your class yet.
          </div>
        ) : (
          <div className="space-y-4">
            {assignments.map((a) => {
              const sub = a.mySubmission;
              return (
                <article key={a._id} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {a.subjectId?.name} · Due <span className="font-mono">{a.dueDate}</span> · Max {a.maxScore} marks
                      </p>
                      <h2 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{a.title}</h2>
                      <p className="text-sm text-slate-600 mt-2 leading-relaxed">{a.description}</p>
                      {a.attachmentUrl && (
                        <a
                          href={a.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block mt-2 text-xs font-semibold text-[#0B7A4B] hover:underline"
                        >
                          Download Attachment ({a.attachmentName || 'Resource'})
                        </a>
                      )}
                    </div>

                    <div className="shrink-0">
                      {sub ? (
                        <div className="text-sm sm:text-right">
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-4 h-4" />
                            {sub.status === 'graded' ? `Graded: ${sub.score}/${a.maxScore}` : 'Submitted'}
                          </span>
                          {sub.fileUrl && (
                            <a
                              href={sub.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-xs text-[#0B7A4B] hover:underline mt-1"
                            >
                              View Uploaded File
                            </a>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveId(a._id)}
                          className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
                        >
                          Submit Work
                        </button>
                      )}
                    </div>
                  </div>

                  {sub?.feedback && (
                    <div className="p-4 bg-[#F3F8F4] border border-slate-200 rounded text-sm text-slate-800">
                      <strong>Teacher Feedback:</strong> {sub.feedback}
                    </div>
                  )}

                  {activeId === a._id && (
                    <form onSubmit={handleSubmit} className="pt-4 border-t border-slate-200 space-y-3">
                      <textarea
                        rows={4}
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Write your assignment answer or notes here..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      />
                      <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>{file ? file.name : 'Attach PDF or image worksheet (optional)'}</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp"
                          onChange={(e) => setFile(e.target.files?.[0] || null)}
                          className="sr-only"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md"
                        >
                          {submitting ? 'Uploading...' : 'Submit Assignment'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveId(null)}
                          className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-md"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
