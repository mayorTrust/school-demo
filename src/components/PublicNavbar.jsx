import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useSchool } from '../context/SchoolContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function PublicNavbar() {
  const { config } = useSchool();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const portalHref = user
    ? user.role === 'admin'
      ? '/portal/admin'
      : user.role === 'teacher'
      ? '/portal/teacher'
      : user.role === 'parent'
      ? '/portal/parent'
      : '/portal/student'
    : '/portal/login';

  const navItems = [
    { to: '/about', label: 'About' },
    { to: '/academics', label: 'Academics' },
    { to: '/admissions', label: 'Admissions' },
    { to: '/school-life', label: 'School Life' },
    { to: '/news', label: 'News & Events' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to="/"
          className="font-serif text-xl font-bold tracking-tight text-[#0A5C36] whitespace-nowrap shrink-0"
        >
          {config.schoolName}
        </Link>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary Navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 ${
                  isActive
                    ? 'text-[#0A5C36] border-b-2 border-[#B68D40]'
                    : 'text-slate-600 hover:text-[#0A5C36]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={portalHref}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#0A5C36] hover:bg-[#0E7344] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            {user ? 'Open Portal' : 'Portal Login'}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-md text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-2.5 rounded-md text-sm font-medium ${
                  isActive ? 'bg-[#F3F8F4] text-[#0A5C36]' : 'text-slate-700 hover:bg-slate-50'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <NavLink
            to="/contact"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Contact
          </NavLink>
          <div className="pt-2">
            <Link
              to={portalHref}
              onClick={() => setMobileOpen(false)}
              className="block w-full text-center px-4 py-2.5 rounded-md text-sm font-semibold bg-[#0A5C36] text-white"
            >
              {user ? 'Open Portal' : 'Portal Login'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
