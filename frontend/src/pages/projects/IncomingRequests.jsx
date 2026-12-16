import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as projectService from '@/api/projectService';
import * as joinRequestService from '@/api/joinRequestService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Spinner from '@/components/ui/Spinner';
import { getInitials, getSafeProfilePicture, getYearLabel } from '@/utils/profile';
import {
  JOIN_REQUEST_STATUSES,
  JOIN_REQUEST_STATUS_BADGES,
  formatProjectDate,
} from '@/utils/projects';

const PAGE_SIZE = 12;

/**
 * Incoming Requests (/projects/:id/requests OR /join-requests/incoming):
 * Allows project owners to review incoming join requests, see applicant
 * skills and messages, accept or reject pending requests, and inspect the
 * current Team Members list.
 */
const IncomingRequests = () => {
  const { id: routeProjectId } = useParams();

  const [ownedProjects, setOwnedProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(routeProjectId || '');
  const [loadingProjects, setLoadingProjects] = useState(!routeProjectId);

  const [project, setProject] = useState(null);
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(Boolean(routeProjectId));
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actingId, setActingId] = useState(null);

  useEffect(() => {
    if (routeProjectId) {
      setSelectedProjectId(routeProjectId);
      setLoadingProjects(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoadingProjects(true);
      setError(null);
      try {
        const data = await projectService.listProjects({ owner: 'me', limit: 50 });
        if (cancelled) return;
        const list = data.projects || [];
        setOwnedProjects(list);
        setSelectedProjectId(list[0]?._id || '');
      } catch (err) {
        if (!cancelled) setError(getApiError(err).message);
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [routeProjectId]);

  const queryParams = useMemo(
    () => ({
      status: status || undefined,
      page,
      limit: PAGE_SIZE,
    }),
    [status, page]
  );

  const requestCounter = useRef(0);

  const loadRequests = useCallback(async (projectId, params) => {
    if (!projectId) {
      setLoading(false);
      setProject(null);
      setRequests([]);
      setPagination(null);
      return;
    }

    const reqNum = ++requestCounter.current;
    setLoading(true);
    setError(null);
    try {
      const data = await joinRequestService.getProjectRequests(projectId, params);
      if (requestCounter.current !== reqNum) return;
      setProject(data.project || null);
      setRequests(data.joinRequests || []);
      setPagination(data.pagination || null);
    } catch (err) {
      if (requestCounter.current !== reqNum) return;
      setError(getApiError(err).message);
      setRequests([]);
      setPagination(null);
    } finally {
      if (requestCounter.current === reqNum) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadRequests(selectedProjectId, queryParams);
    }
  }, [selectedProjectId, queryParams, loadRequests]);

  const handleDecision = async (reqItem, action) => {
    setActingId(reqItem._id);
    setActionError(null);
    setNotice(null);
    try {
      if (action === 'accept') {
        const data = await joinRequestService.acceptJoinRequest(reqItem._id);
        setRequests((prev) =>
          prev.map((item) => (item._id === reqItem._id ? data.joinRequest : item))
        );
        if (data.project) {
          setProject(data.project);
        }
        setNotice(
          `Accepted ${reqItem.student?.fullName || 'student'} onto the team.`
        );
      } else {
        const data = await joinRequestService.rejectJoinRequest(reqItem._id);
        setRequests((prev) =>
          prev.map((item) => (item._id === reqItem._id ? data.joinRequest : item))
        );
        setNotice(`Declined ${reqItem.student?.fullName || 'student'}'s request.`);
      }
    } catch (err) {
      setActionError(getApiError(err).message);
    } finally {
      setActingId(null);
    }
  };

  if (loadingProjects) {
    return <Spinner label="Loading your projects…" />;
  }

  if (!routeProjectId && ownedProjects.length === 0 && !error) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            Incoming Requests
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            Review and manage students asking to join your projects.
          </p>
        </div>
        <EmptyState
          title="No projects yet"
          message="Create a project first so students can request to join your team."
          action={
            <Link to="/projects/new" className="cf-btn-primary">
              Create project
            </Link>
          }
        />
      </div>
    );
  }

  const teamMembers = Array.isArray(project?.teamMembers) ? project.teamMembers : [];
  const teamFull = Boolean(project && teamMembers.length >= project.teamSize);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            Incoming Requests
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {project
              ? `Managing join requests for ${project.title}`
              : 'Review applicants and manage team capacity.'}
          </p>
        </div>
        {project && (
          <Link to={`/projects/${project._id}`} className="cf-btn-secondary">
            View project details
          </Link>
        )}
      </div>

      <Alert type="success" message={notice} onDismiss={() => setNotice(null)} />
      <Alert type="error" message={actionError} onDismiss={() => setActionError(null)} />

      {/* Project selector (overview mode) + Status filter */}
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {!routeProjectId && (
            <div>
              <label htmlFor="incoming-project-select" className="cf-label">
                Project
              </label>
              <select
                id="incoming-project-select"
                className="cf-input"
                value={selectedProjectId}
                onChange={(event) => {
                  setSelectedProjectId(event.target.value);
                  setPage(1);
                }}
              >
                {ownedProjects.map((proj) => (
                  <option key={proj._id} value={proj._id}>
                    {proj.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="incoming-status-filter" className="cf-label">
              Filter by status
            </label>
            <select
              id="incoming-status-filter"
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

          {project && (
            <div className="flex flex-col justify-end">
              <p className="text-sm font-medium text-ink-700">
                Team capacity:{' '}
                <span className="font-bold text-ink-900">
                  {teamMembers.length} / {project.teamSize} members
                </span>
              </p>
              {teamFull && (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  Team is full. Increase team size in Edit Project before accepting more members.
                </p>
              )}
            </div>
          )}
        </div>
      </Card>

      {error ? (
        <div className="space-y-4">
          <Alert type="error" message={error} />
          <div className="flex justify-center gap-3">
            <Link to="/projects/mine" className="cf-btn-secondary">
              Back to My Projects
            </Link>
            {selectedProjectId && (
              <Button type="button" onClick={() => loadRequests(selectedProjectId, queryParams)}>
                Retry
              </Button>
            )}
          </div>
        </div>
      ) : loading ? (
        <Spinner label="Loading incoming requests…" />
      ) : (
        <>
          {requests.length === 0 ? (
            <EmptyState
              title={status ? 'No matching requests' : 'No join requests yet'}
              message={
                status
                  ? 'Try clearing the status filter to view all requests.'
                  : 'When students request to join this project, they will appear here.'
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
                ) : null
              }
            />
          ) : (
            <ul className="space-y-4" aria-label="Incoming join requests">
              {requests.map((reqItem) => {
                const student = typeof reqItem.student === 'object' ? reqItem.student : null;
                const badge =
                  JOIN_REQUEST_STATUS_BADGES[reqItem.status] || JOIN_REQUEST_STATUS_BADGES.pending;
                const pictureSrc = getSafeProfilePicture(student?.profilePicture);
                const subtitle = [
                  student?.collegeName,
                  student?.department,
                  getYearLabel(student?.yearOfStudy),
                ]
                  .filter(Boolean)
                  .join(' · ');
                const requestedDate = formatProjectDate(reqItem.requestedAt || reqItem.createdAt);
                const isPending = reqItem.status === 'pending';
                const isBusy = actingId === reqItem._id;

                return (
                  <li key={reqItem._id}>
                    <article className="cf-card p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3.5">
                          {pictureSrc ? (
                            <img
                              src={pictureSrc}
                              alt=""
                              className="h-11 w-11 shrink-0 rounded-full border border-ink-200 object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white"
                              aria-hidden="true"
                            >
                              {getInitials(student?.fullName)}
                            </span>
                          )}

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-base font-semibold text-ink-900">
                                {student?.fullName || 'Student'}
                              </h2>
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {requestedDate && (
                                <span className="text-xs text-ink-500">
                                  Requested {requestedDate}
                                </span>
                              )}
                            </div>

                            {subtitle && <p className="text-xs text-ink-500">{subtitle}</p>}

                            {student?.skills?.length > 0 && (
                              <ul className="flex flex-wrap gap-1.5" aria-label="Applicant skills">
                                {student.skills.slice(0, 6).map((skill) => (
                                  <li
                                    key={skill}
                                    className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700"
                                  >
                                    {skill}
                                  </li>
                                ))}
                              </ul>
                            )}

                            {reqItem.message ? (
                              <p className="rounded-lg border border-ink-100 bg-ink-50/70 px-3 py-2 text-sm text-ink-700">
                                &ldquo;{reqItem.message}&rdquo;
                              </p>
                            ) : (
                              <p className="text-xs italic text-ink-400">No message included.</p>
                            )}
                          </div>
                        </div>

                        {isPending && (
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              loading={isBusy}
                              disabled={teamFull || Boolean(actingId)}
                              onClick={() => handleDecision(reqItem, 'accept')}
                            >
                              Accept
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              loading={isBusy}
                              disabled={Boolean(actingId)}
                              onClick={() => handleDecision(reqItem, 'reject')}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Incoming requests pagination"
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

          {project && (
            <Card title={`Team Members (${teamMembers.length} / ${project.teamSize})`}>
              {teamMembers.length > 0 ? (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {teamMembers.map((member) => {
                    const m = typeof member === 'object' ? member : { _id: member, fullName: 'Member' };
                    const isLead =
                      (typeof project.owner === 'object' ? project.owner._id : project.owner) ===
                      m._id;
                    return (
                      <li
                        key={m._id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-ink-100 bg-ink-50/60 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink-900">
                            {m.fullName}
                          </p>
                          {m.department && (
                            <p className="truncate text-xs text-ink-500">{m.department}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                          {isLead ? 'Owner' : 'Member'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-ink-500">No team members yet.</p>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
};

export default IncomingRequests;
