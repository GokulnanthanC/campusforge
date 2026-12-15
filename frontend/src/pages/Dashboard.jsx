import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as authService from '@/api/authService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Spinner from '@/components/ui/Spinner';

/**
 * Validate a profile picture URL before rendering it.
 * Only plain https: URLs are shown, and only via <img src> (never as a
 * clickable href). Anything else falls back to initials.
 */
export const getSafeProfilePicture = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};

const getInitials = (fullName) =>
  (fullName || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';

const YEAR_LABELS = { 1: '1st year', 2: '2nd year', 3: '3rd year', 4: '4th year' };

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await authService.getMe();
      setUser(data.user);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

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
          <Button type="button" onClick={loadProfile}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const firstName = user.fullName?.trim().split(/\s+/)[0] || 'there';
  const yearLabel = YEAR_LABELS[user.yearOfStudy] || null;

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
            <Link to="/" className="cf-btn-secondary w-full">
              Explore CampusForge
            </Link>
            <Link to="/about" className="cf-btn-secondary w-full">
              About the platform
            </Link>
            <p className="text-xs leading-relaxed text-ink-500">
              Project creation, team requests, and notifications arrive with
              the next CampusForge phase.
            </p>
          </div>
        </Card>
      </div>

      {/* Project / notification panels — real APIs in the next backend phase */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Project statistics">
          <EmptyState
            title="No projects yet"
            message="Project statistics will appear here once project tracking launches in the next phase."
          />
        </Card>
        <Card title="Recent projects">
          <EmptyState
            title="Nothing here yet"
            message="Your recent projects will show up here when the projects phase ships."
          />
        </Card>
        <Card title="Recent notifications">
          <EmptyState
            title="No notifications"
            message="Team invites and task updates will appear here in the next phase."
          />
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
