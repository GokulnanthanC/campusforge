import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as authService from '@/api/authService';
import * as projectService from '@/api/projectService';
import * as joinRequestService from '@/api/joinRequestService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Spinner from '@/components/ui/Spinner';
import {
  getSafeProfilePicture,
  getInitials,
  getYearLabel,
} from '@/utils/profile';
import { JOIN_REQUEST_STATUS_BADGES, PROJECT_STATUS_BADGES } from '@/utils/projects';

const ProfilePicture = ({ user }) => {
  const src = getSafeProfilePicture(user?.profilePicture);
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="h-16 w-16 shrink-0 rounded-full border border-ink-200 object-cover"
        loading="lazy"
      />
    );
  }
  return (
    <span
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-white"
      aria-hidden="true"
    >
      {getInitials(user?.fullName)}
    </span>
  );
};

const DetailRow = ({ label, value }) => (
  <div className="flex flex-col gap-0.5 border-b border-ink-100 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
    <dt className="text-sm font-medium text-ink-500">{label}</dt>
    <dd className="text-sm font-medium text-ink-900">{value || '—'}</dd>
  </div>
);

/**
 * Protected dashboard (/dashboard).
 *
 * Everything shown from the user comes from the real GET /api/auth/me
 * response. Project statistics, recent projects, and recent notifications
 * have no backend APIs yet (next backend phase), so those panels render
 * explicit empty states instead of invented data.
 */
const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [projectStats, setProjectStats] = useState({ totalCampus: 0, myTotal: 0, openCampus: 0 });
  const [recentProjects, setRecentProjects] = useState([]);
  const [recentRequests, setRecentRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await authService.getMe();
      setUser(data.user);

      // Load project and join request summaries in parallel; keep dashboard resilient.
      const [allRes, myRes, openRes, reqRes] = await Promise.allSettled([
        projectService.listProjects({ limit: 3, sort: 'newest' }),
        projectService.listProjects({ owner: 'me', limit: 1 }),
        projectService.listProjects({ status: 'open', limit: 1 }),
        joinRequestService.getMyJoinRequests({ limit: 3 }),
      ]);
      setRecentProjects(
        allRes.status === 'fulfilled' ? allRes.value.projects || [] : []
      );
      setRecentRequests(
        reqRes.status === 'fulfilled' ? reqRes.value.joinRequests || [] : []
      );
      setProjectStats({
        totalCampus:
          allRes.status === 'fulfilled' ? allRes.value.pagination?.total ?? 0 : 0,
        myTotal:
          myRes.status === 'fulfilled' ? myRes.value.pagination?.total ?? 0 : 0,
        openCampus:
          openRes.status === 'fulfilled' ? openRes.value.pagination?.total ?? 0 : 0,
      });
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <Spinner label="Loading your dashboard…" />;
  }

  if (error || !user) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert
          type="error"
          message={error || 'We could not load your profile. Please try again.'}
        />
        <div className="text-center">
          <Button type="button" onClick={loadDashboard}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const firstName = user.fullName?.trim().split(/\s+/)[0] || 'there';
  const yearLabel = getYearLabel(user.yearOfStudy);

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
          Welcome, {firstName}
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Here is your CampusForge overview.
        </p>
      </div>

      {/* Profile + quick actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Your profile" className="lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <ProfilePicture user={user} />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-ink-900">{user.fullName}</p>
              <p className="text-sm text-ink-500">{user.email}</p>
              {user.bio && (
                <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-600">{user.bio}</p>
              )}
              <dl className="mt-4">
                <DetailRow label="College" value={user.collegeName} />
                <DetailRow label="Department" value={user.department} />
                <DetailRow label="Year of study" value={yearLabel} />
                <DetailRow label="Role" value={user.role} />
              </dl>
              {(user.skills?.length > 0 || user.interests?.length > 0) && (
                <div className="mt-4 space-y-2">
                  {user.skills?.length > 0 && (
                    <p className="text-sm text-ink-600">
                      <span className="font-medium text-ink-900">Skills:</span>{' '}
                      {user.skills.join(', ')}
                    </p>
                  )}
                  {user.interests?.length > 0 && (
                    <p className="text-sm text-ink-600">
                      <span className="font-medium text-ink-900">Interests:</span>{' '}
                      {user.interests.join(', ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>

        <Card title="Quick actions">
          <div className="flex flex-col gap-3">
            <Link to="/projects/new" className="cf-btn-primary w-full">
              Create a project
            </Link>
            <Link to="/projects" className="cf-btn-secondary w-full">
              Explore projects
            </Link>
            <Link to="/projects/mine" className="cf-btn-secondary w-full">
              My projects
            </Link>
            <Link to="/join-requests/incoming" className="cf-btn-secondary w-full">
              Incoming requests
            </Link>
            <Link to="/join-requests/my" className="cf-btn-secondary w-full">
              My join requests
            </Link>
            <Link to="/students" className="cf-btn-secondary w-full">
              Discover students
            </Link>
            <Link to="/profile/edit" className="cf-btn-ghost w-full">
              Edit your profile
            </Link>
          </div>
        </Card>
      </div>

      {/* Project statistics, recent projects, and notifications */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Project statistics">
          <dl className="divide-y divide-ink-100">
            <div className="flex items-center justify-between py-3">
              <dt className="text-sm text-ink-600">My projects</dt>
              <dd className="text-lg font-bold text-ink-900">{projectStats.myTotal}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-sm text-ink-600">Open campus projects</dt>
              <dd className="text-lg font-bold text-emerald-700">{projectStats.openCampus}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-sm text-ink-600">Total campus projects</dt>
              <dd className="text-lg font-bold text-brand-700">{projectStats.totalCampus}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Recent projects">
          {recentProjects.length === 0 ? (
            <EmptyState
              title="No projects yet"
              message="Launch the first project on CampusForge to start collaborating."
              action={
                <Link to="/projects/new" className="cf-btn-primary">
                  Create project
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {recentProjects.map((proj) => {
                const badge = PROJECT_STATUS_BADGES[proj.status] || PROJECT_STATUS_BADGES.open;
                return (
                  <li key={proj._id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/projects/${proj._id}`}
                        className="truncate text-sm font-semibold text-ink-900 hover:text-brand-600"
                      >
                        {proj.title}
                      </Link>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {proj.category} · {proj.teamMembers?.length ?? 1}/{proj.teamSize} members
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="My recent join requests">
          {recentRequests.length === 0 ? (
            <EmptyState
              title="No join requests yet"
              message="Explore open projects and request to join a team to see status updates here."
              action={
                <Link to="/projects" className="cf-btn-secondary">
                  Explore projects
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {recentRequests.map((reqItem) => {
                const badge =
                  JOIN_REQUEST_STATUS_BADGES[reqItem.status] || JOIN_REQUEST_STATUS_BADGES.pending;
                const proj = typeof reqItem.project === 'object' ? reqItem.project : null;
                return (
                  <li key={reqItem._id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      {proj ? (
                        <Link
                          to={`/projects/${proj._id}`}
                          className="truncate text-sm font-semibold text-ink-900 hover:text-brand-600"
                        >
                          {proj.title}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-semibold text-ink-900">
                          Project
                        </span>
                      )}
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
