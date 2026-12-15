import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as userService from '@/api/userService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';
import StudentCard from '@/components/StudentCard';

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;

const initialFilters = {
  search: '',
  college: '',
  department: '',
  skills: '',
  interests: '',
  year: '',
};

/**
 * Student Discovery (/students): searchable/filterable/paginated listing
 * of other students via GET /api/users. The search box debounces; every
 * filter change resets to page 1. Pagination state comes from the backend
 * envelope. Empty/error/loading states are first-class.
 */
const StudentDiscovery = () => {
  const [filters, setFilters] = useState(initialFilters);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [students, setStudents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Debounce the free-text search so typing doesn't fire a request per key.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      college: filters.college.trim() || undefined,
      department: filters.department.trim() || undefined,
      skills: filters.skills.trim() || undefined,
      interests: filters.interests.trim() || undefined,
      year: filters.year === '' ? undefined : Number(filters.year),
      page,
      limit: PAGE_SIZE,
    }),
    [debouncedSearch, filters.college, filters.department, filters.skills, filters.interests, filters.year, page]
  );

  const requestId = useRef(0);

  const loadStudents = useCallback(async (params) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const data = await userService.listStudents(params);
      if (requestId.current !== id) return; // superseded by a newer request
      setStudents(data.users || []);
      setPagination(data.pagination || null);
    } catch (err) {
      if (requestId.current !== id) return;
      setError(getApiError(err).message);
      setStudents([]);
      setPagination(null);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents(queryParams);
  }, [queryParams, loadStudents]);

  const updateFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(initialFilters);
    setPage(1);
  };

  const hasActiveFilters =
    Object.values(filters).some((value) => String(value).trim() !== '') || debouncedSearch !== '';

  const retry = () => loadStudents(queryParams);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
          Discover students
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Find collaborators by name, college, department, skills, or interests.
        </p>
      </div>

      <Card title="Search and filters" description="Filters combine — a student must match every one of them.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            id="discovery-search"
            name="search"
            label="Search"
            type="search"
            placeholder="Name, college, or department"
            value={filters.search}
            onChange={(event) => updateFilter('search', event.target.value)}
          />
          <Input
            id="discovery-college"
            name="college"
            label="College"
            placeholder="e.g. Tech University"
            value={filters.college}
            onChange={(event) => updateFilter('college', event.target.value)}
          />
          <Input
            id="discovery-department"
            name="department"
            label="Department"
            placeholder="e.g. Computer Science"
            value={filters.department}
            onChange={(event) => updateFilter('department', event.target.value)}
          />
          <Input
            id="discovery-skills"
            name="skills"
            label="Skills (all must match)"
            placeholder="React, Node.js"
            value={filters.skills}
            onChange={(event) => updateFilter('skills', event.target.value)}
          />
          <Input
            id="discovery-interests"
            name="interests"
            label="Interests (all must match)"
            placeholder="AI, robotics"
            value={filters.interests}
            onChange={(event) => updateFilter('interests', event.target.value)}
          />
          <div>
            <label htmlFor="discovery-year" className="cf-label">
              Year of study
            </label>
            <select
              id="discovery-year"
              name="year"
              className="cf-input"
              value={filters.year}
              onChange={(event) => updateFilter('year', event.target.value)}
            >
              <option value="">Any year</option>
              <option value="1">1st year</option>
              <option value="2">2nd year</option>
              <option value="3">3rd year</option>
              <option value="4">4th year</option>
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
            <Button type="button" onClick={retry}>
              Retry
            </Button>
          </div>
        </div>
      ) : loading ? (
        <Spinner label="Searching for students…" />
      ) : students.length === 0 ? (
        <EmptyState
          title="No students found"
          message={
            hasActiveFilters
              ? 'No students match those filters. Try broadening your search.'
              : 'No other students are on CampusForge yet. Invite your classmates to join!'
          }
          action={
            hasActiveFilters ? (
              <Button type="button" variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label="Students">
            {students.map((student) => (
              <li key={student._id}>
                <StudentCard student={student} />
              </li>
            ))}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Discovery pagination"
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
                {pagination.total === 1 ? 'student' : 'students'}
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

export default StudentDiscovery;
