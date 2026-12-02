import PublicNavbar from '../../components/PublicNavbar.jsx';
import PublicFooter from '../../components/PublicFooter.jsx';
import ImageWithFallback from '../../components/ImageWithFallback.jsx';
import { MEDIA_ASSETS } from '../../utils/mediaAssets.js';

export default function SchoolLifePage() {
  const pillars = [
    {
      title: 'JETS & Science Club',
      meta: 'Wednesdays · Science Laboratory',
      desc: 'Students build science and technology projects, such as solar-powered devices, and prepare for the JETS science competition.',
    },
    {
      title: 'Debating, Press & Literary Society',
      meta: 'Fridays · Assembly Hall',
      desc: 'Public speaking, debates, quiz contests, and the school magazine run by the Press Club.',
    },
    {
      title: 'Inter-House Sports',
      meta: 'Tuesdays & Thursdays · Sports Field',
      desc: 'Football, athletics, volleyball and table tennis, leading to the yearly Inter-House Sports between Niger, Benue, Ogun and Osun Houses.',
    },
    {
      title: 'Cultural Dance, Drama & Music',
      meta: 'Mondays · Assembly Hall',
      desc: 'Traditional dances, drama, choir and music, performed on Cultural Day and at Founders\u2019 Day.',
    },
    {
      title: 'Prefects & Student Council',
      meta: 'Prefects & House Captains',
      desc: 'Student leaders who work with teachers to keep the school orderly, lead morning assembly and support community projects.',
    },
    {
      title: 'Scouts, Girl Guides & Red Cross',
      meta: 'Fridays · School Field',
      desc: 'Leadership, first aid, camping and community service through the Scouts, Girl Guides and Red Cross Society.',
    },
    {
      title: 'Young Farmers Club',
      meta: 'Wednesdays · School Farm',
      desc: 'Hands-on farming and gardening that builds on Agricultural Science lessons and promotes care for the environment.',
    },
    {
      title: 'Christian Fellowship & Muslim Students\u2019 Society',
      meta: 'Weekly · Own Meeting Venues',
      desc: 'Weekly meetings for Christian and Muslim students, held with mutual respect and tolerance.',
    },
    {
      title: 'Excursions & Educational Trips',
      meta: 'Termly',
      desc: 'Visits to museums, science centres, farms and industries, plus career talks from professionals.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />

      <main className="flex-1">
        <section className="bg-[#0A5C36] text-white py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-[#D4AF6A] uppercase tracking-wider">School Community</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2">
              School Life, Clubs &amp; Sports
            </h1>
            <p className="mt-4 text-slate-300 max-w-2xl text-base leading-relaxed">
              Learning at Crestview goes beyond the classroom, through clubs, sports, cultural activities, prefectship and
              inter-school competitions.
            </p>
          </div>
        </section>

        <section className="py-14 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-14">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200">
              <ImageWithFallback
                src={MEDIA_ASSETS.sportsArts}
                alt="Inter-House Sports at Crestview Academy"
                className="w-full h-full object-cover"
                fallbackTitle="Inter-House Sports"
              />
            </div>
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200">
              <ImageWithFallback
                src={MEDIA_ASSETS.scienceLab}
                alt="Science laboratory practical"
                className="w-full h-full object-cover"
                fallbackTitle="Science Laboratory"
              />
            </div>
          </div>

          <h2 className="font-serif text-3xl font-bold text-[#0A5C36] mb-8">Clubs, Sports &amp; Student Leadership</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pillars.map((item) => (
              <article key={item.title} className="border border-slate-200 rounded-lg p-6 bg-[#F3F8F4]">
                <p className="text-xs text-slate-500">{item.meta}</p>
                <h3 className="font-serif text-xl font-bold text-[#0A5C36] mt-1">{item.title}</h3>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">{item.desc}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
