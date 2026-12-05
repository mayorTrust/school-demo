import { useEffect, useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, Clock, Download, ExternalLink, GraduationCap } from 'lucide-react';
import PortalLayout from '../../components/PortalLayout.jsx';
import WardSelectorBar, { useActiveWard } from '../../components/WardSelectorBar.jsx';
import api from '../../services/api.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export default function ParentAcademics() {
  const { children, activeWard, activeWardId, setActiveWardId } = useActiveWard();
  const [activeTab, setActiveTab] = useState('assignments');
  const [assignments, setAssignments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWardId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      api.get(`/assignments?studentId=${activeWardId}`),
      api.get(`/subjects?studentId=${activeWardId}`),
      api.get(`/learning-materials?studentId=${activeWardId}`),
      api.get(`/timetable?studentId=${activeWardId}`),
    ])
      .then(([aRes, sRes, mRes, tRes]) => {
        setAssignments(aRes.data || []);
        setSubjects(sRes.data || []);
        setMaterials(mRes.data || []);
        setTimetable(tRes.data || []);
      })
      .finally(() => setLoading(false));
  }, [activeWardId]);

  return (
    <PortalLayout title="Assignments, Subjects & Timetable" breadcrumb="Parent Portal / Academics">
      <div className="space-y-6">
        <WardSelectorBar childrenList={children} activeWard={activeWard} onSelectWard={setActiveWardId} />

        {/* Sub-Navigation Tabs */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap gap-2">
          {[
            { id: 'assignments', label: `Homework & Assignments (${assignments.length})`, icon: GraduationCap },
            { id: 'subjects', label: `Subjects & Study Guides (${subjects.length})`, icon: BookOpen },
            { id: 'timetable', label: 'Weekly Class Timetable', icon: Calendar },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                  active ? 'bg-[#0A5C36] text-white' : 'text-slate-700 hover:bg-[#F3F8F4]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-48 bg-white border border-slate-200 rounded-lg animate-pulse" />
        ) : activeTab === 'assignments' ? (
          assignments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
              No assignments posted for your child&apos;s class yet.
            </div>
          ) : (
            <div className="space-y-4">
              {assignments.map((a) => {
                const sub = a.mySubmission;
                return (
                  <article key={a._id} className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-500">
                          {a.subjectId?.name} · Due <span className="font-mono">{a.dueDate}</span> · Max {a.maxScore}{' '}
                          marks
                        </p>
                        <h2 className="font-serif text-lg font-bold text-[#0A5C36] mt-1">{a.title}</h2>
                        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{a.description}</p>
                      </div>
                      <div className="shrink-0">
                        {sub ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            {sub.status === 'graded' ? `Graded: ${sub.score}/${a.maxScore}` : 'Submitted by Ward'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                            <Clock className="w-4 h-4" />
                            Pending Submission
                          </span>
                        )}
                      </div>
                    </div>
                    {sub?.feedback && (
                      <div className="p-3.5 bg-[#F3F8F4] border border-slate-200 rounded text-xs text-slate-800">
                        <strong>Teacher Feedback:</strong> {sub.feedback}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : activeTab === 'subjects' ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-serif text-lg font-bold text-slate-900 mb-3">Enrolled Subjects</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subjects.map((sub) => (
                  <div key={sub._id} className="bg-white border border-slate-200 rounded-lg p-5">
                    <p className="text-xs font-mono text-slate-500">
                      {sub.code} · {sub.department}
                    </p>
                    <h3 className="font-serif text-lg font-bold text-[#0A5C36] mt-1">{sub.name}</h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{sub.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {materials.length > 0 && (
              <div>
                <h2 className="font-serif text-lg font-bold text-slate-900 mb-3">Shared Study Guides &amp; Materials</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {materials.map((m) => (
                    <article
                      key={m._id}
                      className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
                    >
                      <div>
                        <p className="text-xs text-slate-500">
                          {m.subjectId?.name} · {m.teacherId?.fullName || 'Teacher'}
                        </p>
                        <h3 className="font-serif text-base font-bold text-[#0A5C36] mt-1">{m.title}</h3>
                        <p className="text-xs text-slate-600 mt-2 leading-relaxed">{m.description}</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        {m.fileUrl ? (
                          <a
                            href={m.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A5C36] hover:underline"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download {m.fileName || 'Resource'}
                          </a>
                        ) : m.externalUrl ? (
                          <a
                            href={m.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B7A4B] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open Resource Link
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                            <BookOpen className="w-3.5 h-3.5" />
                            Classroom Study Guide
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {DAYS.map((day) => {
              const dayItems = timetable
                .filter((e) => e.dayOfWeek === day)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <div key={day} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-[#0A5C36] text-white px-4 py-3 text-sm font-semibold">{day}</div>
                  <div className="divide-y divide-slate-200">
                    {dayItems.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500">No periods scheduled.</p>
                    ) : (
                      dayItems.map((item) => (
                        <div key={item._id} className="p-4 space-y-1">
                          <p className="font-mono text-xs text-[#9C762F] font-semibold tabular-nums">
                            {item.startTime} – {item.endTime}
                          </p>
                          <p className="text-sm font-bold text-slate-900">{item.subjectId?.name}</p>
                          <p className="text-xs text-slate-600">{item.teacherId?.fullName || 'Teacher'}</p>
                          <p className="text-xs text-slate-500">{item.room}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
