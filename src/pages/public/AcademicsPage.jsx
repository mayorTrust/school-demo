import { useState } from 'react';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';

export default function AcademicsPage() {
  const { subjects, config } = useSchool();
  const [levelFilter, setLevelFilter] = useState('all');

  const filteredSubjects = subjects.filter((s) => {
    if (levelFilter === 'all') return true;
    return s.level === levelFilter || s.level === 'both';
  });

  const gradingScale = config.gradingScale || [
    { grade: 'A1', minScore: 75, maxScore: 100, remark: 'Excellent' },
    { grade: 'B2', minScore: 70, maxScore: 74, remark: 'Very Good' },
    { grade: 'B3', minScore: 65, maxScore: 69, remark: 'Good' },
    { grade: 'C4', minScore: 60, maxScore: 64, remark: 'Credit' },
    { grade: 'C5', minScore: 55, maxScore: 59, remark: 'Credit' },
    { grade: 'C6', minScore: 50, maxScore: 54, remark: 'Credit' },
    { grade: 'D7', minScore: 45, maxScore: 49, remark: 'Pass' },
    { grade: 'E8', minScore: 40, maxScore: 44, remark: 'Pass' },
    { grade: 'F9', minScore: 0, maxScore: 39, remark: 'Fail' },
  ];

  const calendar = config.academicCalendar || [];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        <section className="bg-[#0A5C36] text-white py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-[#D4AF6A] uppercase tracking-wider">Academics</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">
              Curriculum, Subjects &amp; Assessment
            </h1>
            <p className="mt-4 text-slate-300 max-w-2xl text-base leading-relaxed">
              We follow the Nigerian national curriculum for Junior Secondary (JSS 1–3) and Senior Secondary (SSS 1–3),
              with continuous assessment, termly examinations and computer-based practice.
            </p>
          </div>
        </section>

        {/* JSS & SSS Overview */}
        <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="border border-slate-200 rounded-lg p-8 bg-[#F3F8F4]">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">Junior Secondary School (JSS 1–3)</h2>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Gives students a broad foundation in English, Mathematics, Basic Science, Basic Technology, Civic
                Education, Computer Studies and a Nigerian Language, preparing them for the BECE and for Senior
                Secondary School.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li>· Arms: JSS 1A/B, JSS 2A/B, JSS 3A/B</li>
                <li>· Weekly Basic Science practicals and ICT lessons</li>
                <li>· BECE preparation and mock examinations in JSS 3</li>
              </ul>
            </div>

            <div className="border border-slate-200 rounded-lg p-8 bg-[#F3F8F4]">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">Senior Secondary School (SSS 1–3)</h2>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Combines compulsory English Language, Mathematics and Civic Education with Science, Arts and Commercial
                subject combinations, ahead of the WAEC (WASSCE) and NECO (SSCE) examinations.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li>· Arms: SSS 1A/B, SSS 2A/B, SSS 3A/B</li>
                <li>· Mock examinations and computer-based test practice</li>
                <li>· Career guidance and subject-combination counselling</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Subjects Offered */}
        <section className="py-14 bg-[#F3F8F4] border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
              <div>
                <h2 className="font-serif text-3xl font-bold text-[#0A5C36]">Subjects Offered</h2>
                <p className="text-sm text-slate-600 mt-1">Filter curriculum offerings by secondary division.</p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md self-start">
                {[
                  { id: 'all', label: 'All Levels' },
                  { id: 'junior', label: 'Junior (JSS 1–3)' },
                  { id: 'senior', label: 'Senior (SSS 1–3)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLevelFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                      levelFilter === tab.id ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredSubjects.map((sub) => (
                <div key={sub._id} className="bg-white border border-slate-200 rounded-lg p-6">
                  <p className="text-xs font-mono text-slate-500">
                    {sub.code} · {sub.department}
                  </p>
                  <h3 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{sub.name}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{sub.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Assessment Structure & Academic Calendar */}
        <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#0A5C36] mb-4">Assessment &amp; Grading Structure</h2>
            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              Every term grade is compiled from Continuous Assessment (20%), Mid-Term Tests (20%), and End-of-Term
              Examinations (60%). Grades follow the WAEC A1–F9 scale.
            </p>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#0A5C36] text-white text-xs">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Grade</th>
                    <th className="py-3 px-4 font-semibold">Score Range</th>
                    <th className="py-3 px-4 font-semibold">Descriptor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {gradingScale.map((g) => (
                    <tr key={g.grade}>
                      <td className="py-2.5 px-4 font-mono font-bold text-[#0A5C36]">{g.grade}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                        {g.minScore} – {g.maxScore}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{g.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h2 className="font-serif text-2xl font-bold text-[#0A5C36] mb-4">Academic Session Calendar</h2>
            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              Key term milestones, assessment weeks, and resumption dates for the active academic year.
            </p>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {calendar.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Calendar events will appear here once published.</p>
              ) : (
                calendar.map((ev, idx) => (
                  <div key={idx} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{ev.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{ev.category}</p>
                    </div>
                    <span className="font-mono text-xs font-medium text-[#0A5C36] tabular-nums shrink-0">
                      {ev.date}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
