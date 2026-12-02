import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, FileText } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import api from '../../services/api.js';

export default function StudentExams() {
  const [exams, setExams] = useState([]);
  const [filterType, setFilterType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [reviewData, setReviewData] = useState(null);
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    api
      .get('/examinations')
      .then((res) => setExams(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  const openReview = async (attemptId) => {
    setReviewError('');
    try {
      const { data } = await api.get(`/exam-attempts/${attemptId}`);
      setReviewData(data);
    } catch (err) {
      setReviewError(err.response?.data?.error || 'Unable to load examination review');
    }
  };

  const filtered = exams.filter((e) => filterType === 'all' || e.type === filterType);

  return (
    <PortalLayout title="Online Examinations & Tests" breadcrumb="Student Portal / Assessments">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
            {[
              { id: 'all', label: 'All Assessments' },
              { id: 'examination', label: 'Examinations' },
              { id: 'test', label: 'Class Tests' },
              { id: 'quiz', label: 'Quizzes' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterType(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  filterType === t.id ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {reviewError && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-md text-sm text-amber-900">{reviewError}</div>
        )}

        {loading ? (
          <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
            No examinations or tests assigned to your class yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filtered.map((ex) => {
              const att = ex.myAttempt;
              const isCompleted = att && att.status !== 'in_progress';
              return (
                <article key={ex._id} className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-500 capitalize">
                      {ex.type} · {ex.subjectId?.name} · <span className="font-mono">{ex.examDate}</span>
                    </p>
                    <h2 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{ex.title}</h2>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{ex.instructions}</p>
                    <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {ex.durationMinutes} mins
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" /> {ex.totalMarks} marks
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    {isCompleted ? (
                      <>
                        <div className="text-xs">
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Submitted
                          </span>
                          {ex.resultsPublished && att.totalScore !== null ? (
                            <span className="ml-2 font-mono font-bold text-[#0A5C36] tabular-nums">
                              Score: {att.totalScore}/{att.maxScore}
                            </span>
                          ) : (
                            <span className="ml-2 text-slate-500">Awaiting teacher release</span>
                          )}
                        </div>
                        {ex.resultsPublished && (
                          <button
                            type="button"
                            onClick={() => openReview(att._id)}
                            className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 text-slate-800 rounded hover:bg-slate-50"
                          >
                            Review Results
                          </button>
                        )}
                      </>
                    ) : ex.status === 'published' ? (
                      <>
                        <span className="text-xs font-medium text-slate-600">
                          {att?.status === 'in_progress' ? 'Attempt in progress' : 'Ready to start'}
                        </span>
                        <Link
                          to={`/portal/student/exams/${ex._id}/take`}
                          className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] hover:bg-[#0E7344] text-white rounded-md transition-colors"
                        >
                          {att?.status === 'in_progress' ? 'Resume Assessment' : 'Start Assessment'}
                        </Link>
                      </>
                    ) : (
                      <span className="text-xs text-slate-500">Examination closed</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Released Results Review Modal */}
        {reviewData && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="font-serif text-xl font-bold text-[#0A5C36]">{reviewData.exam?.title}</h3>
                  <p className="text-sm font-mono font-semibold text-slate-700 mt-1 tabular-nums">
                    Score: {reviewData.attempt?.totalScore} / {reviewData.attempt?.maxScore}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewData(null)}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                >
                  Close
                </button>
              </div>

              {reviewData.attempt?.teacherFeedback && (
                <div className="p-3 bg-[#F3F8F4] border border-slate-200 rounded text-sm text-slate-800">
                  <strong>Teacher Feedback:</strong> {reviewData.attempt.teacherFeedback}
                </div>
              )}

              <div className="space-y-4">
                {(reviewData.questions || []).map((q, idx) => {
                  const ans = (reviewData.answers || []).find((a) => String(a.questionId) === String(q._id));
                  return (
                    <div key={q._id} className="p-4 border border-slate-200 rounded-md text-sm space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          Question {idx + 1}. {q.prompt}
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#0A5C36] shrink-0 tabular-nums">
                          {ans?.marksAwarded ?? 0}/{q.marks}
                        </span>
                      </div>
                      <p className="text-slate-600">
                        Your Answer: <span className="font-medium text-slate-900">{ans?.selectedOption || ans?.responseText || 'No response'}</span>
                      </p>
                      {q.correctAnswer && (
                        <p className="text-emerald-700 text-xs">Correct Answer: {q.correctAnswer}</p>
                      )}
                      {ans?.teacherComment && (
                        <p className="text-xs text-slate-600 italic">Comment: {ans.teacherComment}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
