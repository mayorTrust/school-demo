import { useState } from 'react';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';

export default function NewsEventsPage() {
  const { announcements, config } = useSchool();
  const [category, setCategory] = useState('all');

  const filtered = announcements.filter((a) => category === 'all' || a.category === category);
  const calendar = config.academicCalendar || [];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        <section className="bg-[#0A5C36] text-white py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-[#D4AF6A] uppercase tracking-wider">News &amp; Events</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">
              School Announcements &amp; Event Calendar
            </h1>
          </div>
        </section>

        <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <h2 className="font-serif text-2xl font-bold text-[#0A5C36]">Latest News</h2>
              <div className="inline-flex items-center gap-1 p-1 bg-[#F3F8F4] border border-slate-200 rounded-md">
                {['all', 'admissions', 'academic', 'event'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded capitalize transition-colors ${
                      category === cat ? 'bg-[#0A5C36] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
                No announcements found in this category.
              </div>
            ) : (
              <div className="space-y-4">
                {filtered.map((item) => (
                  <article key={item._id} className="border border-slate-200 rounded-lg p-6 bg-white">
                    <p className="text-xs text-slate-500">
                      <span className="capitalize font-semibold text-[#0A5C36]">{item.category}</span>
                      {item.eventDate && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono">{item.eventDate}</span>
                        </>
                      )}
                      {item.location && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{item.location}</span>
                        </>
                      )}
                    </p>
                    <h3 className="font-serif text-xl font-bold text-slate-900 mt-1.5">{item.title}</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.content}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <aside className="lg:col-span-4">
            <div className="border border-slate-200 rounded-lg p-6 bg-[#F3F8F4]">
              <h2 className="font-serif text-xl font-bold text-[#0A5C36] mb-4">Upcoming Term Dates</h2>
              <div className="divide-y divide-slate-200">
                {calendar.map((c, i) => (
                  <div key={i} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-mono text-xs text-[#9C762F] font-semibold tabular-nums">{c.date}</p>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.category}</p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
