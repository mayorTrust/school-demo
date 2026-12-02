import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, CheckCircle2, FileText, GraduationCap, ShieldCheck } from 'lucide-react';
import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import ImageWithFallback from '../../components/ImageWithFallback.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';
import { MEDIA_ASSETS } from '../../utils/mediaAssets.js';

export default function HomePage() {
  const { config, announcements, stats, currentSession, currentTerm } = useSchool();

  const featuredNews = announcements.slice(0, 3);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative bg-[#052E1B] text-white overflow-hidden">
          <div className="absolute inset-0">
            <ImageWithFallback
              src={MEDIA_ASSETS.heroCampus}
              alt={`${config.schoolName} school compound`}
              className="w-full h-full object-cover opacity-55"
              fallbackTitle={config.schoolName}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#052E1B]/95 via-[#052E1B]/75 to-[#052E1B]/35" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl"
            >
              <p className="text-xs font-medium tracking-widest uppercase text-[#D4AF6A] mb-4">
                {config.motto} · JSS 1–3 &amp; SSS 1–3
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] text-white">
                Quality secondary education, good character, and results you can trust.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                {config.schoolName} is a Nigerian secondary school that prepares students for the BECE, WAEC and NECO
                examinations through dedicated teachers, firm discipline, and a simple online portal for lessons, tests,
                attendance and report cards.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/admissions"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#B68D40] hover:bg-[#9C762F] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Apply for Admission
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/portal/login"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md border border-white/30 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Student &amp; Staff Portal
                </Link>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Full-Width 4-Column Operational & Statistics Ribbon */}
        <section className="border-b border-slate-200 bg-[#F3F8F4]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-slate-200">
              <div className="lg:pr-6">
                <p className="text-xs font-medium text-slate-500">Active Academic Session</p>
                <p className="font-serif text-2xl font-bold text-[#0A5C36] mt-1 tabular-nums">
                  {currentSession?.name || '2026/2027'}
                </p>
                <p className="text-xs text-slate-600 mt-1">{currentTerm?.name || 'First Term'} in Progress</p>
              </div>
              <div className="lg:px-6">
                <p className="text-xs font-medium text-slate-500">Students on the Portal</p>
                <p className="font-serif text-2xl font-bold text-[#0A5C36] mt-1 tabular-nums">
                  {stats.students}
                </p>
                <p className="text-xs text-slate-600 mt-1">JSS 1 to SSS 3</p>
              </div>
              <div className="lg:px-6">
                <p className="text-xs font-medium text-slate-500">External Examinations</p>
                <p className="font-serif text-2xl font-bold text-[#0A5C36] mt-1">BECE · WAEC · NECO</p>
                <p className="text-xs text-slate-600 mt-1">Preparation from JSS 3 to SSS 3</p>
              </div>
              <div className="lg:pl-6">
                <p className="text-xs font-medium text-slate-500">Subjects Offered</p>
                <p className="font-serif text-2xl font-bold text-[#0A5C36] mt-1 tabular-nums">
                  {Math.max(stats.subjects, 10)} Subjects
                </p>
                <p className="text-xs text-slate-600 mt-1">Science, Arts &amp; Commercial tracks</p>
              </div>
            </div>
          </div>
        </section>

        {/* Principal's Welcome & Mission/Vision */}
        <section className="py-16 lg:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-5">
                <div className="aspect-square max-w-md mx-auto lg:mx-0 overflow-hidden rounded-lg border border-slate-200 bg-[#F3F8F4]">
                  <ImageWithFallback
                    src={MEDIA_ASSETS.principalPortrait}
                    alt={config.principalName}
                    className="w-full h-full object-cover"
                    fallbackTitle={config.principalName}
                  />
                </div>
              </div>

              <div className="lg:col-span-7 space-y-6">
                <div>
                  <p className="text-xs font-medium text-[#9C762F] uppercase tracking-wider">
                    From the Office of the Principal
                  </p>
                  <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#0A5C36] mt-2">
                    Raising disciplined, confident and academically sound young Nigerians.
                  </h2>
                </div>
                <p className="text-base text-slate-600 leading-relaxed">
                  {config.principalMessage}
                </p>
                <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">{config.principalName}</p>
                    <p className="text-xs text-slate-500">{config.principalTitle}</p>
                  </div>
                  <Link
                    to="/about"
                    className="text-sm font-semibold text-[#0A5C36] hover:text-[#0B7A4B] inline-flex items-center gap-1.5"
                  >
                    Read School Philosophy <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4">
                  <div className="p-5 bg-[#F3F8F4] border border-slate-200 rounded-md">
                    <h3 className="font-serif text-lg font-bold text-[#0A5C36]">Our Mission</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      To give every student a sound education, good moral values, and the skills to succeed in the
                      BECE, WAEC and NECO examinations and in life.
                    </p>
                  </div>
                  <div className="p-5 bg-[#F3F8F4] border border-slate-200 rounded-md">
                    <h3 className="font-serif text-lg font-bold text-[#0A5C36]">Our Vision</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      To be a leading secondary school in Nigeria, known for excellent results, good character and
                      responsible citizens.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Academic Pathways & Digital Ecosystem */}
        <section className="py-16 lg:py-20 bg-[#F3F8F4] border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#9C762F] uppercase tracking-wider">Academic Structure</p>
              <h2 className="font-serif text-3xl font-bold text-[#0A5C36] mt-2">
                Junior and Senior Secondary: one school, one digital portal.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
              <div className="bg-white border border-slate-200 rounded-lg p-8">
                <p className="text-xs font-mono text-slate-500">Basic 7–9 · BECE Stage</p>
                <h3 className="font-serif text-2xl font-bold text-[#0A5C36] mt-1">Junior Secondary (JSS 1–3)</h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  Students build a strong foundation in Mathematics, English Language, Basic Science, Basic
                  Technology, Civic Education, Computer Studies and a Nigerian Language, while developing good study
                  habits for the BECE.
                </p>
                <Link
                  to="/academics"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A5C36] hover:text-[#0B7A4B] mt-5"
                >
                  Explore JSS Curriculum <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-8">
                <p className="text-xs font-mono text-slate-500">SSS 1–3 · WAEC &amp; NECO Stage</p>
                <h3 className="font-serif text-2xl font-bold text-[#0A5C36] mt-1">Senior Secondary (SSS 1–3)</h3>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  Students follow the Science, Arts or Commercial track and are prepared for the WAEC (WASSCE) and
                  NECO (SSCE) examinations through lessons, mock exams and computer-based practice.
                </p>
                <Link
                  to="/academics"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A5C36] hover:text-[#0B7A4B] mt-5"
                >
                  Explore SSS Tracks <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* 4 Signature Digital Capabilities */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  icon: GraduationCap,
                  title: 'Personalized Student Portal',
                  desc: 'Individual dashboards tracking timetable, subjects, pending homework, and term averages.',
                },
                {
                  icon: FileText,
                  title: 'Digital Report Cards',
                  desc: 'CA, test and exam scores are compiled automatically into printable PDF report cards for every term.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Daily Attendance Register',
                  desc: 'Real-time classroom attendance tracking with term percentage calculations and alerts.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Online Examinations',
                  desc: 'Timed computer-based tests with automatic marking and teacher feedback, to get students ready for CBT exams.',
                },
              ].map((cap) => {
                const Icon = cap.icon;
                return (
                  <div key={cap.title} className="bg-white border border-slate-200 rounded-lg p-6">
                    <Icon className="w-5 h-5 text-[#0A5C36] mb-3" />
                    <h4 className="text-base font-semibold text-slate-900">{cap.title}</h4>
                    <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{cap.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* School facilities & gallery */}
        <section className="py-16 lg:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium text-[#9C762F] uppercase tracking-wider">School Facilities</p>
                <h2 className="font-serif text-3xl font-bold text-[#0A5C36] mt-2">
                  Science laboratories, a well-stocked library, and sports grounds.
                </h2>
              </div>
              <Link to="/school-life" className="text-sm font-semibold text-[#0A5C36] hover:text-[#0B7A4B] whitespace-nowrap">
                Explore School Life &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                {
                  img: MEDIA_ASSETS.scienceLab,
                  title: 'Science Laboratories',
                  meta: 'Physics · Chemistry · Biology',
                  desc: 'Well-equipped benches where students carry out the practicals required for WAEC and NECO.',
                },
                {
                  img: MEDIA_ASSETS.libraryCommons,
                  title: 'School Library & Reading Room',
                  meta: 'Textbooks · Past Questions · Set Texts',
                  desc: 'A quiet place for private reading, with textbooks, WAEC and NECO past questions and literature set texts.',
                },
                {
                  img: MEDIA_ASSETS.sportsArts,
                  title: 'Sports Field & Assembly Hall',
                  meta: 'Inter-House Sports · Cultural Day',
                  desc: 'A football pitch and running track, plus an assembly hall for morning assembly, drama and cultural displays.',
                },
              ].map((fac) => (
                <article key={fac.title} className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                    <ImageWithFallback
                      src={fac.img}
                      alt={fac.title}
                      className="w-full h-full object-cover"
                      fallbackTitle={fac.title}
                    />
                  </div>
                  <div className="p-6">
                    <p className="text-xs text-slate-500">{fac.meta}</p>
                    <h3 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{fac.title}</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{fac.desc}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Latest News, Events & Achievements */}
        <section className="py-16 lg:py-20 bg-[#F3F8F4] border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium text-[#9C762F] uppercase tracking-wider">School News</p>
                <h2 className="font-serif text-3xl font-bold text-[#0A5C36] mt-2">Latest News &amp; Upcoming Events</h2>
              </div>
              <Link to="/news" className="text-sm font-semibold text-[#0A5C36] hover:text-[#0B7A4B] whitespace-nowrap">
                View All Announcements &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredNews.map((item) => (
                <article key={item._id} className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-500">
                      <span className="capitalize font-medium text-[#0A5C36]">{item.category}</span>
                      {item.eventDate && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono">{item.eventDate}</span>
                        </>
                      )}
                    </p>
                    <h3 className="font-serif text-xl font-bold text-slate-900 mt-2">{item.title}</h3>
                    <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">{item.content}</p>
                  </div>
                  {item.location && (
                    <p className="text-xs text-slate-500 mt-4 pt-3 border-t border-slate-100">Location: {item.location}</p>
                  )}
                </article>
              ))}
            </div>

            {/* SAMPLE TESTIMONIALS: replace with real quotes from your own parents and staff (with their permission) before going live. */}
            <div className="mt-16 grid grid-cols-1 md:grid-cols-2 gap-8">
              <blockquote className="bg-white border border-slate-200 rounded-lg p-7">
                <p className="font-serif text-lg text-slate-800 leading-relaxed">
                  &ldquo;I can check my daughter&rsquo;s attendance, assignments and test scores from my phone. Seeing her
                  results early helped us give her extra support in Mathematics and Physics.&rdquo;
                </p>
                <footer className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
                  <strong className="text-slate-900">Mrs. Ngozi Nwosu</strong> · Parent Representative, SSS 2 Cohort
                </footer>
              </blockquote>

              <blockquote className="bg-white border border-slate-200 rounded-lg p-7">
                <p className="font-serif text-lg text-slate-800 leading-relaxed">
                  &ldquo;Compiling term results used to take weeks. Now teachers enter CA and exam scores once, and the
                  report cards are ready for the Principal to approve.&rdquo;
                </p>
                <footer className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
                  <strong className="text-slate-900">Mr. Daniel Okafor</strong> · Head of Sciences &amp; Senior Physics Teacher
                </footer>
              </blockquote>
            </div>
          </div>
        </section>

        {/* Admission CTA Banner */}
        <section className="bg-[#0A5C36] text-white py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h2 className="font-serif text-3xl sm:text-4xl font-bold">
                Admissions open for the 2027/2028 Academic Session.
              </h2>
              <p className="text-slate-300 mt-3 text-base leading-relaxed">
                Apply online for JSS 1–3 or SSS 1–3, upload your child&rsquo;s last result and birth certificate, and
                track the admission decision online.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <Link
                to="/admissions"
                className="px-6 py-3 rounded-md bg-[#B68D40] hover:bg-[#9C762F] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Start Online Application
              </Link>
              <Link
                to="/contact"
                className="px-6 py-3 rounded-md border border-white/30 hover:bg-white/10 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Contact Admissions
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
