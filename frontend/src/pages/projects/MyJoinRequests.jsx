import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as joinRequestService from '@/api/joinRequestService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Spinner from '@/components/ui/Spinner';
import {
  JOIN_REQUEST_STATUSES,
  JOIN_REQUEST_STATUS_BADGES,
  formatProjectDate,
} from '@/utils/projects';

const PAGE_SIZE = 12;

/**
 * My Join Requests (/join-requests/my): displays all join requests
 * sent by the signed-in student with status filter and pagination.
 */
const MyJoinRequests = () => {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const queryParams = useMemo(
    () => ({
      status: status || undefined,
      page,
      limit: PAGE_SIZE,
    }),
    [status, page]
  );

  const requestId = useRef(0);

  const loadRequests = useCallback(async (params) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const data = await joinRequestService.getMyJoinRequests(params);
      if (requestId.current !== id) return;
      setRequests(data.joinRequests || []);
      setPagination(data.pagination || null);
    } catch (err) {
      if (requestId.current !== id) return;
      setError(getApiError(err).message);
      setRequests([]);
      setPagination(null);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests(queryParams);
  }, [queryParams, loadRequests]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            My Join Requests
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            Track the status of your requests to join campus project teams.
          </p>
        </div>
        <Link to="/projects" className="cf-btn-primary">
          Explore projects
        </Link>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="w-full max-w-xs">
            <label htmlFor="my-requests-status" className="cf-label">
              Filter by status
            </label>
            <select
              id="my-requests-status"
              name="status"
              className="cf-input"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {JOIN_REQUEST_STATUSES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {error ? (
        <div className="space-y-4">
          <Alert type="error" message={error} />
          <div className="text-center">
            <Button type="button" onClick={() => loadRequests(queryParams)}>
              Retry
            </Button>
          </div>
        </div>
      ) : loading ? (
        <Spinner label="Loading your join requests…" />
      ) : requests.length === 0 ? (
        <EmptyState
          title={status ? 'No matching join requests' : 'No join requests yet'}
          message={
            status
              ? 'No requests match the selected status filter.'
              : 'Browse open campus projects and send a join request to start collaborating.'
          }
          action={
            status ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setStatus('');
                  setPage(1);
                }}
              >
                Show all requests
              </Button>
            ) : (
              <Link to="/projects" className="cf-btn-primary">
                Browse projects
              </Link>
            )
          }
        />
      ) : (
        <>
          <ul className="space-y-4" aria-label="My join requests">
            {requests.map((reqItem) => {
              const proj = typeof reqItem.project === 'object' ? reqItem.project : null;
              const ownerName = proj?.owner?.fullName || 'Project Owner';
              const badge =
                JOIN_REQUEST_STATUS_BADGES[reqItem.status] || JOIN_REQUEST_STATUS_BADGES.pending;
              const requestedDate = formatProjectDate(reqItem.requestedAt || reqItem.createdAt);

              return (
                <li key={reqItem._id}>
                  <article className="cf-card p-5 transition-shadow hover:shadow-lift">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {proj?.category && (
                            <span className="rounded-md bg-ink-100 px-2.5 py-0.5 text-xs font-medium text-ink-700">
                              {proj.category}
                            </span>
                          )}
                          {requestedDate && (
                            <span className="text-xs text-ink-500">
                              Requested {requestedDate}
                            </span>
                          )}
                        </div>

                        <h2 className="text-base font-semibold text-ink-900">
                          {proj ? (
                            <Link
                              to={`/projects/${proj._id}`}
                              className="transition-colors hover:text-brand-600"
                            >
                              {proj.title}
                            </Link>
                          ) : (
                            'Project no longer available'
                          )}
                        </h2>

                        {proj && (
                          <p className="text-xs text-ink-500">
                            Owner: <span className="font-medium text-ink-700">{ownerName}</span> ·{' '}
                            {Array.isArray(proj.teamMembers) ? proj.teamMembers.length : 1} /{' '}
                            {proj.teamSize} members
                          </p>
                        )}

                        {reqItem.message ? (
                          <p className="rounded-lg border border-ink-100 bg-ink-50/70 px-3 py-2 text-sm text-ink-700">
                            &ldquo;{reqItem.message}&rdquo;
                          </p>
                        ) : (
                          <p className="text-xs italic text-ink-400">No message included.</p>
                        )}
                      </div>

                      {proj && (
                        <div className="shrink-0">
                          <Link to={`/projects/${proj._id}`} className="cf-btn-secondary">
                            View project
                          </Link>
                        </div>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Join requests pagination"
            >
              <Button
                type="button"
                variant="secondary"
                disabled={!pagination.hasPrevPage || loading}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Previous
              </Button>
              <p className="text-sm text-ink-600" aria-live="polite">
                Page {pagination.page} of {pagination.totalPages} · {pagination.total}{' '}
                {pagination.total === 1 ? 'request' : 'requests'}
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={!pagination.hasNextPage || loading}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
};

export default MyJoinRequests;
