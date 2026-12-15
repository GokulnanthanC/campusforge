import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import Button from '@/components/ui/Button';

const linkClasses = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'text-brand-700' : 'text-ink-600 hover:text-ink-900'
  }`;

const Logo = () => (
  <Link to="/" className="flex items-center gap-2.5" aria-label="CampusForge home">
    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12l2 2 3.5-4" />
      </svg>
    </span>
    <span className="text-lg font-bold tracking-tight text-ink-900">
      Campus<span className="text-brand-600">Forge</span>
    </span>
  </Link>
);

/**
 * Auth-aware public navigation: Login/Register when signed out,
 * Dashboard/Logout when signed in. Collapses to a menu button on mobile.
 */
const Navbar = () => {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const mobileLinkClasses = ({ isActive }) =>
    `block rounded-md px-3 py-2 text-sm font-medium ${
      isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-700 hover:bg-ink-50'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/80 bg-white/90 backdrop-blur">
      <div className="container flex h-16 items-center justify-between gap-4">
        <Logo />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          <NavLink to="/" end className={linkClasses}>
            Home
          </NavLink>
          <NavLink to="/about" className={linkClasses}>
            About
          </NavLink>

          {!isLoading &&
            (isAuthenticated ? (
              <>
                <NavLink to="/dashboard" className={linkClasses}>
                  Dashboard
                </NavLink>
                <span className="mx-2 hidden text-sm text-ink-500 lg:inline" aria-hidden="true">
                  {user?.fullName ? `Hi, ${user.fullName.split(' ')[0]}` : ''}
                </span>
                <Button variant="secondary" onClick={handleLogout} className="ml-1">
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" className="cf-btn-ghost ml-2">
                  Log in
                </Link>
                <Link to="/register" className="cf-btn-primary ml-1">
                  Get started
                </Link>
              </>
            ))}
        </nav>

        <button
          type="button"
          className="rounded-md p-2 text-ink-700 hover:bg-ink-100 md:hidden"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {menuOpen ? (
              <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
      </div>

      {menuOpen && (
        <nav className="border-t border-ink-100 bg-white px-4 py-3 md:hidden" aria-label="Mobile">
          <NavLink to="/" end className={mobileLinkClasses} onClick={() => setMenuOpen(false)}>
            Home
          </NavLink>
          <NavLink to="/about" className={mobileLinkClasses} onClick={() => setMenuOpen(false)}>
            About
          </NavLink>
          {!isLoading &&
            (isAuthenticated ? (
              <>
                <NavLink to="/dashboard" className={mobileLinkClasses} onClick={() => setMenuOpen(false)}>
                  Dashboard
                </NavLink>
                <Button variant="secondary" onClick={handleLogout} className="mt-2 w-full">
                  Log out
                </Button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link
                  to="/login"
                  className="cf-btn-secondary flex-1"
                  onClick={() => setMenuOpen(false)}
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="cf-btn-primary flex-1"
                  onClick={() => setMenuOpen(false)}
                >
                  Get started
                </Link>
              </div>
            ))}
        </nav>
      )}
    </header>
  );
};

export default Navbar;
