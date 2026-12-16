import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as taskService from '@/api/taskService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';
import TaskCard from '@/components/projects/TaskCard';
import {
  TASK_PRIORITIES,
  TASK_SORT_OPTIONS,
  TASK_STATUSES,
  isProjectOwner,
} from '@/utils/projects';

const PAGE_SIZE = 12;

const initialTaskForm = {
  title: '',
  description: '',
  assignedTo: '',
  priority: 'medium',
  dueDate: '',
  status: 'todo',
};

/**
 * Task Management page (/projects/:id/tasks):
 * - Authorized for project owner and team members only (403 otherwise).
 * - Owners can create, edit, assign, update status, and delete tasks.
 * - Team members can view all project tasks, filter by status/assignee,
 *   and update the status of tasks assigned to them (or unassigned tasks).
 */
const ProjectTasks = () => {
  const { id: projectId } = useParams();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState({ total: 0, todo: 0, in_progress: 0, completed: 0 });
  const [pagination, setPagination] = useState(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyTaskId, setBusyTaskId] = useState(null);

  const [formValues, setFormValues] = useState(initialTaskForm);
  const [formErrors, setFormErrors] = useState({});
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const queryParams = useMemo(
    () => ({
      status: statusFilter || undefined,
      assignedTo: assigneeFilter || undefined,
      priority: priorityFilter || undefined,
      search: debouncedSearch || undefined,
      sort,
      page,
      limit: PAGE_SIZE,
    }),
    [statusFilter, assigneeFilter, priorityFilter, debouncedSearch, sort, page]
  );

  const requestCounter = useRef(0);

  const loadTasks = useCallback(async (params) => {
    const reqNum = ++requestCounter.current;
    setLoading(true);
    setError(null);
    try {
      const data = await taskService.listProjectTasks(projectId, params);
      if (requestCounter.current !== reqNum) return;
      setProject(data.project || null);
      setTasks(data.tasks || []);
      setSummary(data.summary || { total: 0, todo: 0, in_progress: 0, completed: 0 });
      setPagination(data.pagination || null);
    } catch (err) {
      if (requestCounter.current !== reqNum) return;
      setError(getApiError(err).message);
      setTasks([]);
      setPagination(null);
    } finally {
      if (requestCounter.current === reqNum) setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    setStatusFilter('');
    setAssigneeFilter('');
    setPriorityFilter('');
    setSearch('');
    setSort('newest');
    setPage(1);
    setFormValues(initialTaskForm);
    setFormErrors({});
    setNotice(null);
    setActionError(null);
  }, [projectId]);

  useEffect(() => {
    loadTasks(queryParams);
  }, [queryParams, loadTasks]);

  const ownerAccess = isProjectOwner(project, user);
  const teamMembers = useMemo(() => {
    if (!project) return [];
    const list = Array.isArray(project.teamMembers) ? [...project.teamMembers] : [];
    const ownerObj = typeof project.owner === 'object' ? project.owner : null;
    if (ownerObj && !list.some((m) => m._id === ownerObj._id)) {
      list.unshift(ownerObj);
    }
    return list;
  }, [project]);

  const handleCreateTask = async (event) => {
    event.preventDefault();
    const errors = {};
    const trimmedTitle = formValues.title.trim();
    if (!trimmedTitle) errors.title = 'Task title is required';
    else if (trimmedTitle.length < 2) errors.title = 'Task title must be at least 2 characters';
    else if (trimmedTitle.length > 140) errors.title = 'Task title must be at most 140 characters';

    if (formValues.description.trim().length > 2000) {
      errors.description = 'Description must be at most 2000 characters';
    }

    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setCreating(true);
    setActionError(null);
    setNotice(null);
    try {
      await taskService.createTask(projectId, {
        title: trimmedTitle,
        description: formValues.description.trim(),
        assignedTo: formValues.assignedTo || null,
        priority: formValues.priority,
        dueDate: formValues.dueDate || null,
        status: formValues.status,
      });
      setFormValues(initialTaskForm);
      setNotice('Task created successfully.');
      await loadTasks(queryParams);
    } catch (err) {
      const apiErr = getApiError(err);
      if (apiErr.details) setFormErrors(apiErr.details);
      setActionError(apiErr.message);
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (taskId, nextStatus) => {
    setBusyTaskId(taskId);
    setActionError(null);
    setNotice(null);
    try {
      await taskService.updateTaskStatus(taskId, nextStatus);
      setNotice('Task status updated.');
      await loadTasks(queryParams);
    } catch (err) {
      setActionError(getApiError(err).message);
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUpdateTask = async (taskId, payload) => {
    setBusyTaskId(taskId);
    setActionError(null);
    setNotice(null);
    try {
      await taskService.updateTask(taskId, payload);
      setNotice('Task updated.');
      await loadTasks(queryParams);
      return true;
    } catch (err) {
      setActionError(getApiError(err).message);
      return false;
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (taskId) => {
    setBusyTaskId(taskId);
    setActionError(null);
    setNotice(null);
    try {
      await taskService.deleteTask(taskId);
      setNotice('Task deleted.');
      await loadTasks(queryParams);
    } catch (err) {
      setActionError(getApiError(err).message);
    } finally {
      setBusyTaskId(null);
    }
  };

  const hasFilters =
    statusFilter !== '' ||
    assigneeFilter !== '' ||
    priorityFilter !== '' ||
    search.trim() !== '' ||
    debouncedSearch !== '';

  const clearFilters = () => {
    setStatusFilter('');
    setAssigneeFilter('');
    setPriorityFilter('');
    setSearch('');
    setPage(1);
  };

  if (loading && !project) {
    return <Spinner label="Loading project tasks…" />;
  }

  if (error && !project) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert type="error" message={error} />
        <div className="flex justify-center gap-3">
          <Link to={`/projects/${projectId}`} className="cf-btn-secondary">
            Back to Project Details
          </Link>
          <Button type="button" onClick={() => loadTasks(queryParams)}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            to={`/projects/${projectId}`}
            className="text-sm font-medium text-ink-600 hover:text-ink-900"
          >
            ← Back to {project?.title || 'Project'}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
              Task Management
            </h1>
            <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              {ownerAccess ? 'Project Owner' : 'Team Member'}
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-600">
            {ownerAccess
              ? 'Create tasks, assign teammates, and track progress across your project.'
              : 'Track project tasks and update the status of tasks assigned to you.'}
          </p>
        </div>
      </div>

      {/* Summary counters */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="!p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Total tasks</p>
          <p className="mt-1 text-2xl font-bold text-ink-900">{summary.total}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Todo</p>
          <p className="mt-1 text-2xl font-bold text-ink-700">{summary.todo}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">In Progress</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{summary.in_progress}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Completed</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{summary.completed}</p>
        </Card>
      </div>

      <Alert type="success" message={notice} onDismiss={() => setNotice(null)} />
      <Alert type="error" message={actionError} onDismiss={() => setActionError(null)} />

      {/* Owner-only Task Creation Form */}
      {ownerAccess && (
        <Card
          title="Create a new task"
          description="Break project work into actionable tasks and assign them to team members."
        >
          <form onSubmit={handleCreateTask} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="task-title"
                name="title"
                label="Task title"
                placeholder="e.g. Build REST API for user profiles"
                value={formValues.title}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, title: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, title: undefined }));
                }}
                error={formErrors.title}
                required
              />

              <div>
                <label htmlFor="task-assignee" className="cf-label">
                  Assign to team member
                </label>
                <select
                  id="task-assignee"
                  name="assignedTo"
                  className="cf-input"
                  value={formValues.assignedTo}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, assignedTo: e.target.value }))
                  }
                >
                  <option value="">Unassigned</option>
                  {teamMembers.map((member) => (
                    <option key={member._id} value={member._id}>
                      {member.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="task-description" className="cf-label">
                Description
              </label>
              <textarea
                id="task-description"
                name="description"
                rows={2}
                maxLength={2000}
                className={`cf-input resize-y ${formErrors.description ? 'cf-input-error' : ''}`}
                placeholder="Optional implementation notes or acceptance criteria."
                value={formValues.description}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, description: e.target.value }))
                }
              />
              {formErrors.description && (
                <p role="alert" className="cf-field-error">
                  {formErrors.description}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="task-priority" className="cf-label">
                  Priority
                </label>
                <select
                  id="task-priority"
                  name="priority"
                  className="cf-input"
                  value={formValues.priority}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, priority: e.target.value }))
                  }
                >
                  {TASK_PRIORITIES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="task-status" className="cf-label">
                  Initial status
                </label>
                <select
                  id="task-status"
                  name="status"
                  className="cf-input"
                  value={formValues.status}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, status: e.target.value }))
                  }
                >
                  {TASK_STATUSES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                id="task-due-date"
                name="dueDate"
                label="Due date"
                type="date"
                value={formValues.dueDate}
                onChange={(e) =>
                  setFormValues((prev) => ({ ...prev, dueDate: e.target.value }))
                }
                error={formErrors.dueDate}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={creating}>
                {creating ? 'Creating…' : 'Add task'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filters & sorting */}
      <Card title="Filter tasks">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            id="tasks-search"
            name="search"
            label="Search"
            type="search"
            placeholder="Search by title"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <div>
            <label htmlFor="tasks-status-filter" className="cf-label">
              Status
            </label>
            <select
              id="tasks-status-filter"
              className="cf-input"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {TASK_STATUSES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tasks-assignee-filter" className="cf-label">
              Assignee
            </label>
            <select
              id="tasks-assignee-filter"
              className="cf-input"
              value={assigneeFilter}
              onChange={(e) => {
                setAssigneeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All assignees</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
              {teamMembers.map((member) => (
                <option key={member._id} value={member._id}>
                  {member.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tasks-priority-filter" className="cf-label">
              Priority
            </label>
            <select
              id="tasks-priority-filter"
              className="cf-input"
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All priorities</option>
              {TASK_PRIORITIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tasks-sort" className="cf-label">
              Sort by
            </label>
            <select
              id="tasks-sort"
              className="cf-input"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              {TASK_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters && (
          <div className="mt-4">
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear all filters
            </Button>
          </div>
        )}
      </Card>

      {/* Task cards */}
      {loading ? (
        <Spinner label="Refreshing tasks…" />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No matching tasks' : 'No tasks yet'}
          message={
            hasFilters
              ? 'Try clearing or adjusting your task filters.'
              : ownerAccess
                ? 'Use the form above to add the first task for your team.'
                : 'The project owner has not created any tasks yet.'
          }
          action={
            hasFilters ? (
              <Button type="button" variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <ul className="space-y-4" aria-label="Project tasks">
            {tasks.map((task) => (
              <li key={task._id}>
                <TaskCard
                  task={task}
                  teamMembers={teamMembers}
                  currentUserId={user?._id}
                  isOwner={ownerAccess}
                  onStatusChange={handleStatusChange}
                  onUpdate={handleUpdateTask}
                  onDelete={handleDeleteTask}
                  busy={busyTaskId === task._id}
                />
              </li>
            ))}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Tasks pagination"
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
                {pagination.total === 1 ? 'task' : 'tasks'}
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

export default ProjectTasks;
