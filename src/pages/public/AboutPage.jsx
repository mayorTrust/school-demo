import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import ImageWithFallback from '../../components/ImageWithFallback.jsx';
import { useSchool } from '../../context/SchoolContext.jsx';
import { MEDIA_ASSETS } from '../../utils/mediaAssets.js';

export default function AboutPage() {
  const { config } = useSchool();

  const leadership = [
    {
      name: config.principalName || 'Mr. Justice Chukwuonye',
      role: config.principalTitle || 'Principal',
      bio: 'Over 20 years of experience in teaching and leading secondary schools, with a strong focus on discipline and examination success.',
    },
    {
      name: 'Mr. Chukwuemeka Obi',
      role: 'Vice Principal (Academics)',
      bio: 'Oversees JSS and SSS academic standards, BECE, WAEC and NECO preparation, and the online assessment system.',
    },
    {
      name: 'Mrs. Hauwa Ibrahim',
      role: 'Vice Principal (Administration & Student Welfare)',
      bio: 'Leads student welfare and counselling, the prefect body, the house system, clubs and societies, and parent engagement.',
    },
  ];

  const values = [
    {
      title: '01. Integrity',
      desc: 'Honesty in our studies, in examinations and in everyday life. We say no to examination malpractice.',
    },
    {
      title: '02. Hard Work & Excellence',
      desc: 'High expectations, regular practice and the confidence to do well in every examination.',
    },
    {
      title: '03. Respect & Discipline',
      desc: 'Respect for teachers, elders, school rules and one another, building on good training from home.',
    },
    {
      title: '04. Service & Patriotism',
      desc: 'Training students to serve their community, protect the environment and love their country, Nigeria.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        <section className="bg-[#0A5C36] text-white py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 max-w-4xl">
            <p className="text-xs font-medium text-[#D4AF6A] uppercase tracking-wider">About {config.schoolName}</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">
              Academic excellence, discipline and good character for the Nigerian child.
            </h1>
            <p className="mt-4 text-slate-300 text-lg leading-relaxed max-w-2xl">
              We combine the national curriculum, caring teachers and modern tools so that every student can succeed.
            </p>
          </div>
        </section>

        <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-serif text-3xl font-bold text-[#0A5C36]">Our History &amp; Educational Philosophy</h2>
            <p className="text-slate-600 leading-relaxed">
              {config.schoolName} was established with a clear conviction: secondary school students flourish when high
              expectations are paired with personal attention from teachers and clear feedback on progress. Today the
              school serves students from Junior Secondary (JSS 1–3) to Senior Secondary (SSS 1–3), following the
              Nigerian national curriculum and preparing them for the BECE, WAEC and NECO examinations.
            </p>
            <p className="text-slate-600 leading-relaxed">
              To keep parents informed, we built one online platform where classroom teaching, continuous assessment,
              attendance and report cards come together, so students and parents can follow progress from JSS 1 to
              SSS 3.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4">
              <div className="p-6 bg-[#F3F8F4] border border-slate-200 rounded-lg">
                <h3 className="font-serif text-xl font-bold text-[#0A5C36]">Mission</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  To nurture knowledgeable, disciplined and caring young people through quality teaching and sound moral
                  instruction.
                </p>
              </div>
              <div className="p-6 bg-[#F3F8F4] border border-slate-200 rounded-lg">
                <h3 className="font-serif text-xl font-bold text-[#0A5C36]">Vision</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  To be the school of first choice for parents who want excellent results and good character for their
                  children.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200">
              <ImageWithFallback
                src={MEDIA_ASSETS.libraryCommons}
                alt="Crestview Academy school library"
                className="w-full h-full object-cover"
                fallbackTitle="School Library"
              />
            </div>
            <p className="text-xs text-slate-500 italic mt-2">
              Our library gives students a quiet place to read, research and prepare for examinations.
            </p>
          </div>
        </section>

        <section className="py-16 bg-[#F3F8F4] border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-serif text-3xl font-bold text-[#0A5C36] mb-8">Our Core Values</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {values.map((v) => (
                <div key={v.title} className="bg-white border border-slate-200 rounded-lg p-6">
                  <h3 className="font-serif text-lg font-bold text-[#0A5C36]">{v.title}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{v.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-3xl font-bold text-[#0A5C36] mb-8">School Leadership &amp; Management</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {leadership.map((leader) => (
              <div key={leader.name} className="border border-slate-200 rounded-lg p-6 bg-white">
                <h3 className="font-serif text-xl font-bold text-slate-900">{leader.name}</h3>
                <p className="text-xs font-medium text-[#9C762F] mt-1">{leader.role}</p>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">{leader.bio}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
