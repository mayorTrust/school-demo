import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';

export default function TeacherExams() {
  const { user, profile } = useAuth();
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [showCreate, setShowCreate] = useState(false);

  const [newExam, setNewExam] = useState({
    title: '',
    type: 'examination',
    classId: '',
    subjectId: '',
    examDate: new Date().toISOString().slice(0, 10),
    durationMinutes: 30,
    instructions: 'Answer all questions carefully before submitting.',
    randomizeQuestions: true,
    randomizeOptions: true,
  });

  const [activeExam, setActiveExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [qForm, setQForm] = useState({
    type: 'mcq',
    prompt: '',
    optionsText: 'Option A\nOption B\nOption C\nOption D',
    correctAnswer: 'Option A',
    marks: 2,
  });
  const [qImage, setQImage] = useState(null);

  const [attemptsPanel, setAttemptsPanel] = useState(null);
  const [gradingAttempt, setGradingAttempt] = useState(null);
  const [gradeInputs, setGradeInputs] = useState({});
  const [teacherFeedback, setTeacherFeedback] = useState('');
  const [msg, setMsg] = useState('');

  const loadExams = () => {
    api.get('/examinations').then((res) => setExams(res.data || []));
  };

  useEffect(() => {
    loadExams();
    if (user?.role === 'teacher' && profile) {
      const cls = profile.assignedClasses || [];
      const subs = profile.assignedSubjects || [];
      setClasses(cls);
      setSubjects(subs);
      setNewExam((prev) => ({
        ...prev,
        classId: cls[0]?._id || cls[0] || '',
        subjectId: subs[0]?._id || subs[0] || '',
      }));
    } else {
      Promise.all([api.get('/classes'), api.get('/subjects')]).then(([cRes, sRes]) => {
        const cls = cRes.data.classes || [];
        const subs = sRes.data || [];
        setClasses(cls);
        setSubjects(subs);
        setNewExam((prev) => ({
          ...prev,
          classId: cls[0]?._id || '',
          subjectId: subs[0]?._id || '',
        }));
      });
    }
  }, [user, profile]);

  const handleCreateExam = async (e) => {
    e.preventDefault();
    const { data } = await api.post('/examinations', newExam);
    setShowCreate(false);
    setNewExam((prev) => ({ ...prev, title: '' }));
    loadExams();
    openManageQuestions(data._id);
  };

  const openManageQuestions = async (examId) => {
    const { data } = await api.get(`/examinations/${examId}`);
    setActiveExam(data.exam);
    setQuestions(data.questions || []);
    setAttemptsPanel(null);
  };

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    if (!activeExam) return;
    const fd = new FormData();
    fd.append('examinationId', activeExam._id);
    fd.append('type', qForm.type);
    fd.append('prompt', qForm.prompt);
    fd.append('marks', qForm.marks);

    let opts = [];
    if (qForm.type === 'mcq') {
      opts = qForm.optionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (qForm.type === 'true_false') {
      opts = ['True', 'False'];
    }
    fd.append('options', JSON.stringify(opts));
    fd.append('correctAnswer', ['short_answer', 'essay'].includes(qForm.type) ? '' : qForm.correctAnswer);
    if (qImage) fd.append('image', qImage);

    await api.post('/questions', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    setQForm((prev) => ({ ...prev, prompt: '' }));
    setQImage(null);
    openManageQuestions(activeExam._id);
    loadExams();
  };

  const handleDeleteQuestion = async (qid) => {
    await api.delete(`/questions/${qid}`);
    openManageQuestions(activeExam._id);
    loadExams();
  };

  const updateExamStatus = async (examId, payload) => {
    await api.put(`/examinations/${examId}`, payload);
    setMsg('Examination status updated.');
    loadExams();
    if (activeExam && String(activeExam._id) === String(examId)) {
      openManageQuestions(examId);
    }
  };

  const openAttempts = async (examId) => {
    const { data } = await api.get(`/exam-attempts/exam/${examId}`);
    setAttemptsPanel(data);
    setActiveExam(null);
    setGradingAttempt(null);
  };

  const openGradeAttempt = async (attemptId) => {
    const { data } = await api.get(`/exam-attempts/${attemptId}`);
    setGradingAttempt(data);
    const init = {};
    for (const a of data.answers || []) {
      init[String(a._id)] = {
        marksAwarded: a.marksAwarded ?? 0,
        teacherComment: a.teacherComment || '',
      };
    }
    setGradeInputs(init);
    setTeacherFeedback(data.attempt?.teacherFeedback || '');
  };

  const submitGrades = async () => {
    if (!gradingAttempt) return;
    const marks = Object.entries(gradeInputs).map(([answerId, val]) => ({
      answerId,
      marksAwarded: Number(val.marksAwarded || 0),
      teacherComment: val.teacherComment || '',
    }));
    await api.put(`/exam-attempts/${gradingAttempt.attempt._id}/grade`, { marks, teacherFeedback });
    setMsg('Attempt marks saved.');
    openAttempts(gradingAttempt.exam._id);
  };

  return (
    <PortalLayout title="Examinations, Tests & Marking" breadcrumb="Teacher Portal / Examinations">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-600">
            Create objective and subjective assessments, publish to classes, and mark student submissions.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md hover:bg-[#0E7344]"
          >
            <Plus className="w-4 h-4" /> Create Assessment
          </button>
        </div>

        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-sm text-emerald-800">{msg}</div>}

        {showCreate && (
          <form onSubmit={handleCreateExam} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0A5C36]">New Examination or Class Test</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                value={newExam.title}
                onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
                placeholder="Assessment title"
                className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <select
                value={newExam.type}
                onChange={(e) => setNewExam({ ...newExam, type: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="examination">Examination</option>
                <option value="test">Class Test</option>
                <option value="quiz">Quiz</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <select
                value={newExam.classId}
                onChange={(e) => setNewExam({ ...newExam, classId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {classes.map((c) => (
                  <option key={c._id || c} value={c._id || c}>{c.name || c}</option>
                ))}
              </select>
              <select
                value={newExam.subjectId}
                onChange={(e) => setNewExam({ ...newExam, subjectId: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {subjects.map((s) => (
                  <option key={s._id || s} value={s._id || s}>{s.name || s}</option>
                ))}
              </select>
              <input
                type="date"
                value={newExam.examDate}
                onChange={(e) => setNewExam({ ...newExam, examDate: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="number"
                min={5}
                value={newExam.durationMinutes}
                onChange={(e) => setNewExam({ ...newExam, durationMinutes: Number(e.target.value) })}
                placeholder="Minutes"
                className="px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <textarea
              rows={2}
              value={newExam.instructions}
              onChange={(e) => setNewExam({ ...newExam, instructions: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />

            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newExam.randomizeQuestions}
                  onChange={(e) => setNewExam({ ...newExam, randomizeQuestions: e.target.checked })}
                />
                Randomize question order
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newExam.randomizeOptions}
                  onChange={(e) => setNewExam({ ...newExam, randomizeOptions: e.target.checked })}
                />
                Randomize MCQ options
              </label>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md">
                Save Draft &amp; Add Questions
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-md"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Examinations Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-6 font-semibold">Assessment</th>
                  <th className="py-3 px-4 font-semibold">Class · Subject</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Questions</th>
                  <th className="py-3 px-4 font-semibold text-right">Attempts</th>
                  <th className="py-3 px-6 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {exams.map((ex) => (
                  <tr key={ex._id}>
                    <td className="py-3 px-6">
                      <p className="font-semibold text-slate-900">{ex.title}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {ex.examDate} · {ex.durationMinutes}m · {ex.totalMarks} marks
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {ex.classId?.name} · {ex.subjectId?.name}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold capitalize">
                      {ex.status} {ex.resultsPublished ? '· Results Released' : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{ex.questionCount || 0}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{ex.attemptCount || 0}</td>
                    <td className="py-3 px-6 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openManageQuestions(ex._id)}
                        className="px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                      >
                        Questions
                      </button>
                      <button
                        type="button"
                        onClick={() => openAttempts(ex._id)}
                        className="px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded hover:bg-slate-50"
                      >
                        Submissions
                      </button>
                      {ex.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => updateExamStatus(ex._id, { status: 'published' })}
                          className="px-2.5 py-1 text-xs font-semibold bg-[#0A5C36] text-white rounded"
                        >
                          Publish
                        </button>
                      )}
                      {ex.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => updateExamStatus(ex._id, { status: 'closed' })}
                          className="px-2.5 py-1 text-xs font-semibold bg-amber-700 text-white rounded"
                        >
                          Close
                        </button>
                      )}
                      {!ex.resultsPublished && (
                        <button
                          type="button"
                          onClick={() => updateExamStatus(ex._id, { resultsPublished: true })}
                          className="px-2.5 py-1 text-xs font-semibold bg-emerald-700 text-white rounded"
                        >
                          Release Results
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Question Builder Panel */}
        {activeExam && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#0A5C36]">Question Bank: {activeExam.title}</h3>
                <p className="text-xs text-slate-500">Total Marks: {activeExam.totalMarks}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveExam(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Close Panel
              </button>
            </div>

            <form onSubmit={handleAddQuestion} className="p-4 bg-[#F3F8F4] border border-slate-200 rounded-md space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={qForm.type}
                  onChange={(e) => setQForm({ ...qForm, type: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="mcq">Multiple Choice (Auto-Graded)</option>
                  <option value="true_false">True or False (Auto-Graded)</option>
                  <option value="fill_gap">Fill-in-the-Gap (Auto-Graded)</option>
                  <option value="short_answer">Short Answer (Manual Marking)</option>
                  <option value="essay">Essay Question (Manual Marking)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={qForm.marks}
                  onChange={(e) => setQForm({ ...qForm, marks: Number(e.target.value) })}
                  placeholder="Marks"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setQImage(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600 self-center"
                />
              </div>

              <textarea
                rows={2}
                required
                value={qForm.prompt}
                onChange={(e) => setQForm({ ...qForm, prompt: e.target.value })}
                placeholder="Enter question prompt..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              />

              {qForm.type === 'mcq' && (
                <textarea
                  rows={3}
                  value={qForm.optionsText}
                  onChange={(e) => setQForm({ ...qForm, optionsText: e.target.value })}
                  placeholder="One option per line"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                />
              )}

              {['mcq', 'true_false', 'fill_gap'].includes(qForm.type) && (
                <input
                  type="text"
                  required
                  value={qForm.correctAnswer}
                  onChange={(e) => setQForm({ ...qForm, correctAnswer: e.target.value })}
                  placeholder={qForm.type === 'true_false' ? 'True or False' : 'Exact correct answer'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                />
              )}

              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0A5C36] text-white rounded-md">
                Add Question to Exam
              </button>
            </form>

            <div className="space-y-3">
              {questions.map((q, i) => (
                <div key={q._id} className="p-4 border border-slate-200 rounded-md flex items-start justify-between gap-4">
                  <div className="text-sm space-y-1">
                    <p className="font-semibold text-slate-900">
                      {i + 1}. {q.prompt}
                    </p>
                    <p className="text-xs text-slate-500">
                      Type: {q.type} · Marks: {q.marks} {q.correctAnswer ? `· Answer: ${q.correctAnswer}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuestion(q._id)}
                    className="p-1.5 text-slate-400 hover:text-rose-700"
                    aria-label="Delete question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Submissions & Manual Marking Panel */}
        {attemptsPanel && (
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-serif text-xl font-bold text-[#0A5C36]">
                Submissions: {attemptsPanel.exam?.title}
              </h3>
              <button type="button" onClick={() => setAttemptsPanel(null)} className="text-xs font-semibold text-slate-600">
                Close
              </button>
            </div>

            {attemptsPanel.attempts.length === 0 ? (
              <p className="text-sm text-slate-500">No student attempts submitted yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F3F8F4] border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Objective</th>
                      <th className="py-2.5 px-4 text-right">Subjective</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {attemptsPanel.attempts.map((a) => (
                      <tr key={a._id}>
                        <td className="py-2.5 px-4 font-medium">
                          {a.studentId?.fullName} <span className="font-mono text-xs text-slate-500">({a.studentId?.studentId})</span>
                        </td>
                        <td className="py-2.5 px-4 capitalize text-xs font-semibold">{a.status}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{a.objectiveScore}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{a.subjectiveScore}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                          {a.totalScore}/{a.maxScore}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openGradeAttempt(a._id)}
                            className="px-3 py-1 text-xs font-semibold bg-[#0A5C36] text-white rounded"
                          >
                            Mark / Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {gradingAttempt && (
              <div className="p-5 bg-[#F3F8F4] border border-slate-200 rounded-lg space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif text-lg font-bold text-[#0A5C36]">
                    Marking: {gradingAttempt.attempt?.studentId?.fullName}
                  </h4>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Objective answers auto-scored
                  </span>
                </div>

                {(gradingAttempt.questions || []).map((q, idx) => {
                  const ans = (gradingAttempt.answers || []).find((a) => String(a.questionId) === String(q._id));
                  const val = ans ? gradeInputs[String(ans._id)] || { marksAwarded: 0, teacherComment: '' } : null;
                  return (
                    <div key={q._id} className="p-4 bg-white border border-slate-200 rounded-md space-y-2 text-sm">
                      <p className="font-semibold text-slate-900">
                        Q{idx + 1} ({q.type}, {q.marks} marks): {q.prompt}
                      </p>
                      <p className="text-slate-700">
                        Student Answer: <strong>{ans?.selectedOption || ans?.responseText || 'No response'}</strong>
                      </p>
                      {ans && val && (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
                          <div>
                            <label className="block text-xs text-slate-500 mb-1">Marks (0–{q.marks})</label>
                            <input
                              type="number"
                              min={0}
                              max={q.marks}
                              value={val.marksAwarded}
                              onChange={(e) =>
                                setGradeInputs((prev) => ({
                                  ...prev,
                                  [String(ans._id)]: { ...val, marksAwarded: Number(e.target.value) },
                                }))
                              }
                              className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs text-slate-500 mb-1">Teacher Remark</label>
                            <input
                              type="text"
                              value={val.teacherComment}
                              onChange={(e) =>
                                setGradeInputs((prev) => ({
                                  ...prev,
                                  [String(ans._id)]: { ...val, teacherComment: e.target.value },
                                }))
                              }
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Overall Teacher Feedback</label>
                  <input
                    type="text"
                    value={teacherFeedback}
                    onChange={(e) => setTeacherFeedback(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={submitGrades}
                  className="px-5 py-2 text-sm font-semibold bg-[#0A5C36] text-white rounded-md"
                >
                  Save Marks &amp; Recalculate Score
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
