import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as userService from '@/api/userService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Spinner from '@/components/ui/Spinner';
import {
  getSafeProfilePicture,
  getInitials,
  getYearLabel,
} from '@/utils/profile';

/**
 * Read-only view of the signed-in user's full profile (GET /api/users/me).
 * Supports the loading -> error-with-retry -> content flow, plus a success
 * banner when arriving back from Edit Profile.
 */
const MyProfile = () => {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showSaved, setShowSaved] = useState(Boolean(location.state?.saved));

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await userService.getMyProfile();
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
    return <Spinner label="Loading your profile…" />;
  }

  if (error || !user) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert type="error" message={error || 'We could not load your profile. Please try again.'} />
        <div className="text-center">
          <Button type="button" onClick={loadProfile}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const pictureSrc = getSafeProfilePicture(user.profilePicture);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">My Profile</h1>
          <p className="mt-1 text-sm text-ink-600">
            This is how you appear to other students in discovery.
          </p>
        </div>
        <Link to="/profile/edit" className="cf-btn-primary">
          Edit profile
        </Link>
      </div>

      <Alert
        type="success"
        message={showSaved ? 'Your profile has been updated.' : null}
        onDismiss={() => setShowSaved(false)}
      />

      <Card>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          {pictureSrc ? (
            <img
              src={pictureSrc}
              alt=""
              className="h-24 w-24 shrink-0 rounded-full border border-ink-200 object-cover"
              loading="lazy"
            />
          ) : (
            <span
              className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-brand-600 text-2xl font-bold text-white"
              aria-hidden="true"
            >
              {getInitials(user.fullName)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-ink-900">{user.fullName}</h2>
            <p className="mt-0.5 text-sm text-ink-500">{user.email}</p>
            {user.bio ? (
              <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-600">{user.bio}</p>
            ) : (
              <p className="mt-3 text-sm italic text-ink-400">No bio yet — add one when you edit your profile.</p>
            )}

            <dl className="mt-5 divide-y divide-ink-100">
              {[
                ['College', user.collegeName],
                ['Department', user.department],
                ['Year of study', getYearLabel(user.yearOfStudy)],
                ['Role', user.role],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-sm font-medium text-ink-500">{label}</dt>
                  <dd className="text-sm font-medium text-ink-900">{value || '—'}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="mt-6 grid gap-6 border-t border-ink-100 pt-6 sm:grid-cols-2">
          <section aria-labelledby="my-skills">
            <h3 id="my-skills" className="text-sm font-semibold text-ink-900">
              Skills
            </h3>
            {user.skills?.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {user.skills.map((skill) => (
                  <li
                    key={skill}
                    className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-400">No skills listed yet.</p>
            )}
          </section>
          <section aria-labelledby="my-interests">
            <h3 id="my-interests" className="text-sm font-semibold text-ink-900">
              Interests
            </h3>
            {user.interests?.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {user.interests.map((interest) => (
                  <li
                    key={interest}
                    className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-medium text-ink-700"
                  >
                    {interest}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-400">No interests listed yet.</p>
            )}
          </section>
        </div>
      </Card>
    </div>
  );
};

export default MyProfile;
