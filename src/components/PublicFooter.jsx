import { Link } from 'react-router-dom';
import { SchoolCrest } from './BrandMark.jsx';
import { useSchool } from '../context/SchoolContext.jsx';

export default function PublicFooter() {
  const { config } = useSchool();

  return (
    <footer className="bg-[#052E1B] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <SchoolCrest className="w-8 h-8 shrink-0" />
              <span className="font-serif text-lg font-bold text-white">{config.schoolName}</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed mb-3">
              Motto: {config.motto}
            </p>
            <p className="text-sm text-slate-400 leading-relaxed">{config.address}</p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">The School</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/about" className="hover:text-white transition-colors">About the School</Link></li>
              <li><Link to="/academics" className="hover:text-white transition-colors">Junior &amp; Senior Academics</Link></li>
              <li><Link to="/admissions" className="hover:text-white transition-colors">Admissions &amp; Applications</Link></li>
              <li><Link to="/school-life" className="hover:text-white transition-colors">School Life &amp; Clubs</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Online Portal</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/portal/login" className="hover:text-white transition-colors">Student Portal</Link></li>
              <li><Link to="/portal/login" className="hover:text-white transition-colors">Parent Portal</Link></li>
              <li><Link to="/portal/login" className="hover:text-white transition-colors">Teacher Workspace</Link></li>
              <li><Link to="/portal/login" className="hover:text-white transition-colors">School Administration</Link></li>
              <li><Link to="/news" className="hover:text-white transition-colors">News &amp; Events</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Admissions Office</h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>{config.phone}</li>
              <li>{config.email}</li>
              <li>Mon – Fri · 7:30 am – 3:30 pm</li>
              <li className="pt-1">
                <Link to="/contact" className="text-[#D4AF6A] hover:text-white font-medium transition-colors">
                  Book a School Visit &rarr;
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <p>&copy; {new Date().getFullYear()} {config.schoolName}. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link to="/admissions" className="hover:text-white transition-colors">Admission Policy</Link>
            <Link to="/academics" className="hover:text-white transition-colors">Exam Policy</Link>
            <Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
