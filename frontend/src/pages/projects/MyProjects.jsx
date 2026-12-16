import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as projectService from '@/api/projectService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';
import ProjectCard from '@/components/ProjectCard';
import { PROJECT_SORT_OPTIONS, PROJECT_STATUSES } from '@/utils/projects';

const PAGE_SIZE = 12;

/**
 * My Projects (/projects/mine): manages projects owned by the signed-in student
 * with search, status filter, sorting, pagination, quick Edit, and inline Delete.
 */
const MyProjects = () => {
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(
    location.state?.deletedTitle
      ? `Deleted "${location.state.deletedTitle}".`
      : null
  );
  const [confirmId, setConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const queryParams = useMemo(
    () => ({
      owner: 'me',
      search: debouncedSearch || undefined,
      status: status || undefined,
      sort,
      page,
      limit: PAGE_SIZE,
    }),
    [debouncedSearch, status, sort, page]
  );

  const requestId = useRef(0);

  const loadMyProjects = useCallback(async (params) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const data = await projectService.listProjects(params);
      if (requestId.current !== id) return;
      setProjects(data.projects || []);
      setPagination(data.pagination || null);
    } catch (err) {
      if (requestId.current !== id) return;
      setError(getApiError(err).message);
      setProjects([]);
      setPagination(null);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyProjects(queryParams);
  }, [queryParams, loadMyProjects]);

  const handleDelete = async (project) => {
    setDeletingId(project._id);
    setError(null);
    try {
      await projectService.deleteProject(project._id);
      setConfirmId(null);
      setNotice(`Deleted "${project.title}".`);
      await loadMyProjects(queryParams);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setDeletingId(null);
    }
  };

  const hasFilters = search.trim() !== '' || status !== '' || debouncedSearch !== '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            My Projects
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            Projects you created and lead on CampusForge.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/projects" className="cf-btn-secondary">
            Explore projects
          </Link>
          <Link to="/projects/new" className="cf-btn-primary">
            Create project
          </Link>
        </div>
      </div>

      <Alert type="success" message={notice} onDismiss={() => setNotice(null)} />

      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            id="my-projects-search"
            name="search"
            label="Search your projects"
            type="search"
            placeholder="Filter by title"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />

          <div>
            <label htmlFor="my-projects-status" className="cf-label">
              Status
            </label>
            <select
              id="my-projects-status"
              name="status"
              className="cf-input"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="my-projects-sort" className="cf-label">
              Sort by
            </label>
            <select
              id="my-projects-sort"
              name="sort"
              className="cf-input"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
            >
              {PROJECT_SORT_OPTIONS.map((opt) => (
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
            <Button type="button" onClick={() => loadMyProjects(queryParams)}>
              Retry
            </Button>
          </div>
        </div>
      ) : loading ? (
        <Spinner label="Loading your projects…" />
      ) : projects.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No matching projects' : 'You have not created any projects yet'}
          message={
            hasFilters
              ? 'Try clearing your search or status filter.'
              : 'Launch a project to share your idea and recruit collaborators across campus.'
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Link to="/projects/new" className="cf-btn-primary">
                Create your first project
              </Link>
            )
          }
        />
      ) : (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label="My projects">
            {projects.map((project) => {
              const isConfirming = confirmId === project._id;
              const isDeleting = deletingId === project._id;

              return (
                <li key={project._id}>
                  <ProjectCard
                    project={project}
                    isOwner
                    actions={
                      isConfirming ? (
                        <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                          <span className="text-xs font-medium text-red-800">Delete project?</span>
                          <div className="flex gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              className="!px-2.5 !py-1 !text-xs"
                              disabled={isDeleting}
                              onClick={() => setConfirmId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              className="!px-2.5 !py-1 !text-xs"
                              loading={isDeleting}
                              onClick={() => handleDelete(project)}
                            >
                              {isDeleting ? 'Deleting…' : 'Confirm'}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <Link
                            to={`/projects/${project._id}`}
                            className="cf-btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            View
                          </Link>
                          <Link
                            to={`/projects/${project._id}/tasks`}
                            className="cf-btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            Tasks
                          </Link>
                          <Link
                            to={`/projects/${project._id}/requests`}
                            className="cf-btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            Requests
                          </Link>
                          <Link
                            to={`/projects/${project._id}/edit`}
                            className="cf-btn-primary !px-3 !py-1.5 !text-xs"
                          >
                            Edit
                          </Link>
                          <Button
                            type="button"
                            variant="ghost"
                            className="!px-3 !py-1.5 !text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => setConfirmId(project._id)}
                          >
                            Delete
                          </Button>
                        </>
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="My projects pagination"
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
                {pagination.total === 1 ? 'project' : 'projects'}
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

export default MyProjects;
