import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag } from 'lucide-react';
import api from '../../services/api.js';

export default function StudentExamRunner() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [flagged, setFlagged] = useState(new Set());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [saveState, setSaveState] = useState('Saved');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);

  const autoSubmittedRef = useRef(false);
  const attemptIdRef = useRef(null);

  useEffect(() => {
    api
      .post(`/examinations/${examId}/start`)
      .then(({ data }) => {
        setExam(data.exam);
        setAttempt(data.attempt);
        attemptIdRef.current = data.attempt?._id;
        setQuestions(data.questions || []);
        setRemainingSeconds(data.remainingSeconds ?? 0);
        setFlagged(new Set(data.attempt?.flaggedQuestions || []));

        const initialAns = {};
        for (const a of data.savedAnswers || []) {
          initialAns[String(a.questionId)] = a.selectedOption || a.responseText || '';
        }
        setAnswers(initialAns);
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Unable to start examination.');
      })
      .finally(() => setLoading(false));
  }, [examId]);

  const handleSubmitExam = useCallback(async () => {
    if (!attemptIdRef.current || submitting) return;
    setSubmitting(true);
    try {
      const { data } = await api.post(`/exam-attempts/${attemptIdRef.current}/submit`);
      setSubmittedResult(data);
      setConfirmOpen(false);
    } catch (err) {
      setError(err.response?.data?.error || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }, [submitting]);

  useEffect(() => {
    if (!attempt || submittedResult || error) return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            handleSubmitExam();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt, submittedResult, error, handleSubmitExam]);

  const persistAnswer = async (question, value) => {
    if (!attemptIdRef.current) return;
    setSaveState('Saving...');
    try {
      const isOption = ['mcq', 'true_false'].includes(question.type);
      await api.put(`/exam-attempts/${attemptIdRef.current}/answer`, {
        questionId: question._id,
        selectedOption: isOption ? value : '',
        responseText: isOption ? '' : value,
        flaggedQuestions: Array.from(flagged),
      });
      setSaveState('All answers saved');
    } catch {
      setSaveState('Retry saving...');
    }
  };

  const handleSelectValue = (question, value) => {
    setAnswers((prev) => ({ ...prev, [String(question._id)]: value }));
    persistAnswer(question, value);
  };

  const toggleFlag = async (qid) => {
    const next = new Set(flagged);
    if (next.has(qid)) next.delete(qid);
    else next.add(qid);
    setFlagged(next);
    if (attemptIdRef.current) {
      await api.put(`/exam-attempts/${attemptIdRef.current}/answer`, {
        flaggedQuestions: Array.from(next),
      }).catch(() => {});
    }
  };

  const formatTimer = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">Preparing secure examination session...</p>
      </div>
    );
  }

  if (submittedResult) {
    return (
      <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
          <h1 className="font-serif text-2xl font-bold text-[#0A5C36]">Examination Submitted</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your responses for <strong>{exam?.title}</strong> have been securely recorded and timestamped. Results will
            appear in your portal once released by your teacher.
          </p>
          <button
            type="button"
            onClick={() => navigate('/portal/student/exams')}
            className="px-6 py-2.5 rounded-md bg-[#0A5C36] text-white text-sm font-semibold hover:bg-[#0E7344]"
          >
            Return to Assessments
          </button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F3F8F4] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-lg p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-rose-700 mx-auto" />
          <h1 className="font-serif text-xl font-bold text-slate-900">Examination Unavailable</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/portal/student/exams')}
            className="px-5 py-2 rounded-md bg-[#0A5C36] text-white text-sm font-semibold"
          >
            Back to Assessments
          </button>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIdx];
  const currentAnswer = currentQ ? answers[String(currentQ._id)] || '' : '';
  const answeredCount = questions.filter((q) => Boolean(String(answers[String(q._id)] || '').trim())).length;
  const lowTime = remainingSeconds <= 120;

  return (
    <div className="min-h-screen bg-[#F3F8F4] flex flex-col">
      {/* Top Examination Bar */}
      <header className="sticky top-0 z-30 bg-[#0A5C36] text-white px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-slate-300 truncate">{exam?.subjectId?.name} · {exam?.classId?.name}</p>
          <h1 className="font-serif text-base sm:text-lg font-bold truncate">{exam?.title}</h1>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-300">{saveState}</span>
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded font-mono text-sm font-bold tabular-nums ${
              lowTime ? 'bg-rose-600 text-white' : 'bg-white/15 text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatTimer(remainingSeconds)}</span>
          </div>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="px-4 py-2 rounded-md bg-[#B68D40] hover:bg-[#9C762F] text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            Submit Exam
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Question Area */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          {currentQ && (
            <>
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="text-xs font-mono text-slate-500">
                  Question {currentIdx + 1} of {questions.length} · {currentQ.marks} marks
                </div>
                <button
                  type="button"
                  onClick={() => toggleFlag(String(currentQ._id))}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition-colors ${
                    flagged.has(String(currentQ._id))
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {flagged.has(String(currentQ._id)) ? 'Flagged for Review' : 'Flag Question'}
                </button>
              </div>

              <div className="space-y-4">
                <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
                  {currentQ.prompt}
                </p>

                {currentQ.imageUrl && (
                  <img
                    src={currentQ.imageUrl}
                    alt="Question diagram"
                    className="max-h-72 rounded border border-slate-200"
                  />
                )}

                {['mcq', 'true_false'].includes(currentQ.type) ? (
                  <div className="space-y-2.5 pt-2">
                    {(currentQ.options || []).map((opt, oIdx) => {
                      const selected = currentAnswer === opt;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleSelectValue(currentQ, opt)}
                          className={`w-full text-left px-4 py-3.5 rounded-md border text-sm transition-colors flex items-center gap-3 ${
                            selected
                              ? 'border-[#0A5C36] bg-[#0A5C36]/5 text-[#0A5C36] font-semibold'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs font-mono shrink-0 ${
                              selected ? 'border-[#0A5C36] bg-[#0A5C36] text-white' : 'border-slate-400 text-slate-500'
                            }`}
                          >
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : currentQ.type === 'fill_gap' ? (
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Your Answer</label>
                    <input
                      type="text"
                      value={currentAnswer}
                      onChange={(e) => handleSelectValue(currentQ, e.target.value)}
                      placeholder="Type the missing word or value..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    />
                  </div>
                ) : (
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Written Response ({currentQ.type === 'essay' ? 'Essay' : 'Short Answer'})
                    </label>
                    <textarea
                      rows={currentQ.type === 'essay' ? 7 : 4}
                      value={currentAnswer}
                      onChange={(e) => handleSelectValue(currentQ, e.target.value)}
                      placeholder="Write your complete answer here..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A5C36]"
                    />
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous
                </button>
                <button
                  type="button"
                  disabled={currentIdx === questions.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-40"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </section>

        {/* Navigator Palette */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div>
            <h2 className="font-serif text-lg font-bold text-slate-900">Question Navigator</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {answeredCount} of {questions.length} answered
            </p>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const qid = String(q._id);
              const isAnswered = Boolean(String(answers[qid] || '').trim());
              const isFlagged = flagged.has(qid);
              const isCurrent = idx === currentIdx;

              return (
                <button
                  key={qid}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-10 rounded font-mono text-xs font-semibold border transition-colors ${
                    isCurrent
                      ? 'ring-2 ring-[#0A5C36] border-[#0A5C36] bg-[#0A5C36] text-white'
                      : isFlagged
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : isAnswered
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 text-xs text-slate-600 space-y-1.5">
            <p>· Answered questions appear in green.</p>
            <p>· Flagged questions appear in amber.</p>
            <p>· Unanswered questions appear in white.</p>
          </div>
        </aside>
      </div>

      {/* Submission Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#0A5C36]">Confirm Examination Submission</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              You have answered <strong>{answeredCount}</strong> of <strong>{questions.length}</strong> questions. Once
              submitted, you cannot change your responses.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-md text-slate-700"
              >
                Continue Reviewing
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitExam}
                className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344] disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
