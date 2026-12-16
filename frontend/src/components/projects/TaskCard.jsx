import React, { useState } from 'react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { getInitials, getSafeProfilePicture } from '@/utils/profile';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_BADGES,
  TASK_STATUSES,
  TASK_STATUS_BADGES,
  formatProjectDate,
  toDateInputValue,
} from '@/utils/projects';

const AssigneeBadge = ({ assignee }) => {
  if (!assignee) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-400">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-ink-300 text-[10px] font-semibold text-ink-400">
          —
        </span>
        Unassigned
      </span>
    );
  }

  const src = getSafeProfilePicture(assignee.profilePicture);
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-ink-700">
      {src ? (
        <img
          src={src}
          alt=""
          className="h-6 w-6 shrink-0 rounded-full border border-ink-200 object-cover"
          loading="lazy"
        />
      ) : (
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white"
          aria-hidden="true"
        >
          {getInitials(assignee.fullName)}
        </span>
      )}
      <span className="truncate">{assignee.fullName}</span>
    </span>
  );
};

/**
 * Task Card displaying title, description, priority label, due date,
 * assignee information, status control, and owner-only edit/assign/delete actions.
 */
const TaskCard = ({
  task,
  teamMembers = [],
  currentUserId,
  isOwner = false,
  onStatusChange,
  onUpdate,
  onDelete,
  busy = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState({
    title: task.title || '',
    description: task.description || '',
    priority: task.priority || 'medium',
    status: task.status || 'todo',
    assignedTo: task.assignedTo?._id || '',
    dueDate: toDateInputValue(task.dueDate),
  });
  const [editError, setEditError] = useState(null);

  const statusMeta = TASK_STATUS_BADGES[task.status] || TASK_STATUS_BADGES.todo;
  const priorityMeta = TASK_PRIORITY_BADGES[task.priority] || TASK_PRIORITY_BADGES.medium;
  const assignee = typeof task.assignedTo === 'object' ? task.assignedTo : null;
  const creator = typeof task.createdBy === 'object' ? task.createdBy : null;
  const dueDateText = formatProjectDate(task.dueDate);
  const createdText = formatProjectDate(task.createdAt);

  const canUpdateStatus =
    isOwner ||
    !assignee ||
    (currentUserId && assignee._id === currentUserId);

  const isOverdue = Boolean(
    task.dueDate &&
      task.status !== 'completed' &&
      new Date(task.dueDate).getTime() < Date.now()
  );

  const startEdit = () => {
    setDraft({
      title: task.title || '',
      description: task.description || '',
      priority: task.priority || 'medium',
      status: task.status || 'todo',
      assignedTo: assignee?._id || '',
      dueDate: toDateInputValue(task.dueDate),
    });
    setEditError(null);
    setEditing(true);
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    if (!draft.title.trim() || draft.title.trim().length < 2) {
      setEditError('Task title must be at least 2 characters');
      return;
    }
    setEditError(null);
    const ok = await onUpdate(task._id, {
      title: draft.title.trim(),
      description: draft.description.trim(),
      priority: draft.priority,
      status: draft.status,
      assignedTo: draft.assignedTo || null,
      dueDate: draft.dueDate || null,
    });
    if (ok) {
      setEditing(false);
    }
  };

  if (editing && isOwner) {
    return (
      <article className="cf-card p-5">
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-900">Edit task</h3>
          </div>
          <Input
            id={`edit-title-${task._id}`}
            label="Task title"
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            error={editError}
            required
          />
          <div>
            <label htmlFor={`edit-desc-${task._id}`} className="cf-label">
              Description
            </label>
            <textarea
              id={`edit-desc-${task._id}`}
              rows={3}
              maxLength={2000}
              className="cf-input resize-y"
              value={draft.description}
              onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor={`edit-assignee-${task._id}`} className="cf-label">
                Assign to
              </label>
              <select
                id={`edit-assignee-${task._id}`}
                className="cf-input"
                value={draft.assignedTo}
                onChange={(e) => setDraft((prev) => ({ ...prev, assignedTo: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {teamMembers.map((member) => (
                  <option key={member._id} value={member._id}>
                    {member.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`edit-priority-${task._id}`} className="cf-label">
                Priority
              </label>
              <select
                id={`edit-priority-${task._id}`}
                className="cf-input"
                value={draft.priority}
                onChange={(e) => setDraft((prev) => ({ ...prev, priority: e.target.value }))}
              >
                {TASK_PRIORITIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`edit-status-${task._id}`} className="cf-label">
                Status
              </label>
              <select
                id={`edit-status-${task._id}`}
                className="cf-input"
                value={draft.status}
                onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value }))}
              >
                {TASK_STATUSES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <Input
              id={`edit-due-${task._id}`}
              label="Due date"
              type="date"
              value={draft.dueDate}
              onChange={(e) => setDraft((prev) => ({ ...prev, dueDate: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Save task
            </Button>
          </div>
        </form>
      </article>
    );
  }

  return (
    <article className="cf-card flex flex-col gap-4 p-5 transition-shadow hover:shadow-lift">
      {/* Top badges row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${priorityMeta.className}`}
          >
            {priorityMeta.label} priority
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
          {isOverdue && (
            <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
              Overdue
            </span>
          )}
        </div>

        {dueDateText && (
          <span className="text-xs font-medium text-ink-600">
            Due <span className="font-semibold text-ink-900">{dueDateText}</span>
          </span>
        )}
      </div>

      {/* Title & description */}
      <div>
        <h3 className="text-base font-semibold text-ink-900">{task.title}</h3>
        {task.description && (
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-600">
            {task.description}
          </p>
        )}
      </div>

      {/* Assignee, metadata & status/owner controls */}
      <div className="flex flex-col gap-3 border-t border-ink-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <AssigneeBadge assignee={assignee} />
          <p className="text-xs text-ink-400">
            {creator ? `Created by ${creator.fullName}` : 'Task'}
            {createdText ? ` · ${createdText}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor={`task-status-${task._id}`} className="sr-only">
              Status for {task.title}
            </label>
            <select
              id={`task-status-${task._id}`}
              aria-label={`Status for ${task.title}`}
              className="cf-input !w-auto !py-1.5 !text-xs font-medium"
              value={task.status}
              disabled={!canUpdateStatus || busy}
              onChange={(event) => onStatusChange(task._id, event.target.value)}
            >
              {TASK_STATUSES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {isOwner && !confirmDelete && (
            <>
              <Button
                type="button"
                variant="secondary"
                className="!px-3 !py-1.5 !text-xs"
                disabled={busy}
                onClick={startEdit}
              >
                Edit
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="!px-3 !py-1.5 !text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            </>
          )}

          {isOwner && confirmDelete && (
            <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1">
              <span className="text-xs font-medium text-red-800">Delete?</span>
              <Button
                type="button"
                variant="secondary"
                className="!px-2 !py-1 !text-xs"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                className="!px-2 !py-1 !text-xs"
                loading={busy}
                onClick={() => onDelete(task._id)}
              >
                Confirm
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

export default TaskCard;
