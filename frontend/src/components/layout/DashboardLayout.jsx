import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import NotificationBell from '@/components/NotificationBell';
import { isAiEnabled } from '@/utils/features';

const sidebarLinkClasses = ({ isActive }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-brand-600 text-white shadow-sm'
      : 'text-ink-700 hover:bg-ink-100 hover:text-ink-900'
  }`;

/**
 * Shell for the protected area: sidebar on desktop, top bar on mobile.
 * Logout clears the session (AuthContext) and returns to the landing page.
 */
const DashboardLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const firstName = user?.fullName?.trim().split(/\s+/)[0];

  const navItems = (
    <>
      <NavLink to="/dashboard" end className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10-3a1 1 0 011-1h4a1 1 0 011 1v6a1 1 0 01-1 1h-4a1 1 0 01-1-1v-6z" />
        </svg>
        Dashboard
      </NavLink>
      <NavLink to="/projects" end className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h5l2 2h7a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
        </svg>
        Explore Projects
      </NavLink>
      <NavLink to="/projects/mine" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
        My Projects
      </NavLink>
      <NavLink to="/projects/new" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        Create Project
      </NavLink>
      <NavLink to="/join-requests/my" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
        </svg>
        My Join Requests
      </NavLink>
      <NavLink to="/join-requests/incoming" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
        Incoming Requests
      </NavLink>
      <NavLink to="/notifications" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        Notifications
      </NavLink>
      {isAiEnabled() && (
        <NavLink to="/ai/ideas" className={sidebarLinkClasses}>
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          AI Idea Generator
        </NavLink>
      )}
      <NavLink to="/students" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
        </svg>
        Discover Students
      </NavLink>
      <NavLink to="/profile" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        My Profile
      </NavLink>
      <NavLink to="/" className={sidebarLinkClasses}>
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10" />
        </svg>
        Back to site
      </NavLink>
    </>
  );

  return (
    <div className="min-h-screen bg-ink-50 lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-ink-200/80 bg-white p-5 lg:flex">
        <Link to="/" className="flex items-center gap-2.5 px-1" aria-label="CampusForge home">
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

        <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1" aria-label="Dashboard">
          {navItems}
        </nav>

        <div className="mt-auto border-t border-ink-100 pt-4">
          {user && (
            <div className="px-1 pb-3">
              <p className="truncate text-sm font-semibold text-ink-900">{user.fullName}</p>
              <p className="truncate text-xs text-ink-500">{user.email}</p>
            </div>
          )}
          <button type="button" onClick={handleLogout} className="cf-btn-secondary w-full">
            Log out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 border-b border-ink-200/80 bg-white/95 backdrop-blur lg:hidden">
        <div className="container flex h-16 items-center justify-between gap-3">
          <Link to="/" className="text-base font-bold tracking-tight text-ink-900">
            Campus<span className="text-brand-600">Forge</span>
          </Link>
          <div className="flex items-center gap-2">
            <NotificationBell />
            {firstName && (
              <span className="hidden max-w-[10rem] truncate text-sm font-medium text-ink-600 sm:inline">
                {firstName}
              </span>
            )}
            <button type="button" onClick={handleLogout} className="cf-btn-secondary !px-3 !py-2">
              Log out
            </button>
          </div>
        </div>
        <nav className="container flex gap-2 overflow-x-auto pb-3 whitespace-nowrap" aria-label="Dashboard">
          {navItems}
        </nav>
      </header>

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 hidden h-16 items-center justify-end gap-4 border-b border-ink-200/80 bg-white/90 px-6 backdrop-blur lg:flex">
          <NotificationBell />
        </div>
        <main className="container py-6 sm:py-8">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
};

export default DashboardLayout;
