import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as projectService from '@/api/projectService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';
import ProjectCard from '@/components/ProjectCard';
import { isAiEnabled } from '@/utils/features';
import {
  PROJECT_CATEGORIES,
  PROJECT_SORT_OPTIONS,
  PROJECT_STATUSES,
  isProjectOwner,
} from '@/utils/projects';

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;

const initialFilters = {
  search: '',
  category: '',
  technology: '',
  status: '',
  sort: 'newest',
};

/**
 * Explore Projects (/projects): browse, search by title, filter by
 * technology, category, and status, sort, and paginate all campus projects.
 */
const ExploreProjects = () => {
  const { user } = useAuth();
  const [filters, setFilters] = useState(initialFilters);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      category: filters.category || undefined,
      technology: filters.technology.trim() || undefined,
      status: filters.status || undefined,
      sort: filters.sort || 'newest',
      page,
      limit: PAGE_SIZE,
    }),
    [debouncedSearch, filters.category, filters.technology, filters.status, filters.sort, page]
  );

  const requestId = useRef(0);

  const loadProjects = useCallback(async (params) => {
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
    loadProjects(queryParams);
  }, [queryParams, loadProjects]);

  const updateFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(initialFilters);
    setPage(1);
  };

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.category !== '' ||
    filters.technology.trim() !== '' ||
    filters.status !== '' ||
    debouncedSearch !== '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            Explore projects
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            Browse campus initiatives, filter by stack or category, and find teams to collaborate with.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAiEnabled() && (
            <Link to="/ai/ideas" className="cf-btn-secondary">
              AI Idea Generator
            </Link>
          )}
          <Link to="/projects/mine" className="cf-btn-secondary">
            My projects
          </Link>
          <Link to="/projects/new" className="cf-btn-primary">
            Create project
          </Link>
        </div>
      </div>

      <Card
        title="Search, filter & sort"
        description="Search by title or narrow down projects by category, technology, and status."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            id="explore-search"
            name="search"
            label="Search by title"
            type="search"
            placeholder="e.g. Study Matcher"
            value={filters.search}
            onChange={(event) => updateFilter('search', event.target.value)}
          />

          <div>
            <label htmlFor="explore-category" className="cf-label">
              Category
            </label>
            <select
              id="explore-category"
              name="category"
              className="cf-input"
              value={filters.category}
              onChange={(event) => updateFilter('category', event.target.value)}
            >
              <option value="">All categories</option>
              {PROJECT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <Input
            id="explore-technology"
            name="technology"
            label="Technology"
            placeholder="React, Node.js"
            value={filters.technology}
            onChange={(event) => updateFilter('technology', event.target.value)}
          />

          <div>
            <label htmlFor="explore-status" className="cf-label">
              Status
            </label>
            <select
              id="explore-status"
              name="status"
              className="cf-input"
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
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
            <label htmlFor="explore-sort" className="cf-label">
              Sort by
            </label>
            <select
              id="explore-sort"
              name="sort"
              className="cf-input"
              value={filters.sort}
              onChange={(event) => updateFilter('sort', event.target.value)}
            >
              {PROJECT_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-4">
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear all filters
            </Button>
          </div>
        )}
      </Card>

      {error ? (
        <div className="space-y-4">
          <Alert type="error" message={error} />
          <div className="text-center">
            <Button type="button" onClick={() => loadProjects(queryParams)}>
              Retry
            </Button>
          </div>
        </div>
      ) : loading ? (
        <Spinner label="Loading projects…" />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects found"
          message={
            hasActiveFilters
              ? 'No projects match your current search or filters. Try adjusting them.'
              : 'No projects have been posted yet. Be the first to launch one!'
          }
          action={
            hasActiveFilters ? (
              <Button type="button" variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Link to="/projects/new" className="cf-btn-primary">
                Create project
              </Link>
            )
          }
        />
      ) : (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label="Projects">
            {projects.map((project) => (
              <li key={project._id}>
                <ProjectCard project={project} isOwner={isProjectOwner(project, user)} />
              </li>
            ))}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Projects pagination"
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

export default ExploreProjects;
