export const PROJECT_CATEGORIES = [
  'Web Development',
  'Mobile App',
  'AI / ML',
  'Data Science',
  'IoT & Hardware',
  'Cybersecurity',
  'Blockchain',
  'Game Development',
  'Cloud & DevOps',
  'UI/UX & Design',
  'Research',
  'Other',
];

export const PROJECT_STATUSES = [
  { value: 'open', label: 'Open for teammates' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export const PROJECT_STATUS_BADGES = {
  open: {
    label: 'Open',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  in_progress: {
    label: 'In progress',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  completed: {
    label: 'Completed',
    className: 'border-brand-200 bg-brand-50 text-brand-700',
  },
  archived: {
    label: 'Archived',
    className: 'border-ink-200 bg-ink-100 text-ink-600',
  },
};

export const JOIN_REQUEST_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
];

export const JOIN_REQUEST_STATUS_BADGES = {
  pending: {
    label: 'Pending',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  accepted: {
    label: 'Accepted',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  rejected: {
    label: 'Rejected',
    className: 'border-red-200 bg-red-50 text-red-700',
  },
};

export const TASK_STATUSES = [
  { value: 'todo', label: 'Todo' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export const TASK_STATUS_BADGES = {
  todo: {
    label: 'Todo',
    className: 'border-ink-200 bg-ink-100 text-ink-700',
  },
  in_progress: {
    label: 'In Progress',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  completed: {
    label: 'Completed',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

export const TASK_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const TASK_PRIORITY_BADGES = {
  low: {
    label: 'Low',
    className: 'border-ink-200 bg-ink-50 text-ink-600',
  },
  medium: {
    label: 'Medium',
    className: 'border-brand-200 bg-brand-50 text-brand-700',
  },
  high: {
    label: 'High',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  urgent: {
    label: 'Urgent',
    className: 'border-red-200 bg-red-50 text-red-700',
  },
};

export const TASK_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'due_date', label: 'Due date (soonest)' },
];

export const NOTIFICATION_TYPES = [
  { value: 'join_request_received', label: 'Join request received' },
  { value: 'join_request_accepted', label: 'Join request accepted' },
  { value: 'join_request_rejected', label: 'Join request declined' },
  { value: 'task_assigned', label: 'Task assigned' },
  { value: 'task_status_changed', label: 'Task status updated' },
  { value: 'general', label: 'General' },
];

export const NOTIFICATION_TYPE_META = {
  join_request_received: {
    label: 'Join Request',
    className: 'border-brand-200 bg-brand-50 text-brand-700',
    cta: 'Review requests',
  },
  join_request_accepted: {
    label: 'Accepted',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    cta: 'Open project',
  },
  join_request_rejected: {
    label: 'Declined',
    className: 'border-red-200 bg-red-50 text-red-700',
    cta: 'View project',
  },
  task_assigned: {
    label: 'Task Assigned',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
    cta: 'Open tasks',
  },
  task_status_changed: {
    label: 'Task Update',
    className: 'border-brand-200 bg-brand-50 text-brand-700',
    cta: 'Open tasks',
  },
  general: {
    label: 'Notice',
    className: 'border-ink-200 bg-ink-100 text-ink-700',
    cta: 'View',
  },
};

export const getNotificationLink = (notification) => {
  const projectId =
    typeof notification?.relatedProject === 'object'
      ? notification.relatedProject?._id
      : notification?.relatedProject;
  if (!projectId) return '/notifications';
  if (notification.type === 'join_request_received') {
    return `/projects/${projectId}/requests`;
  }
  if (notification.type === 'task_assigned' || notification.type === 'task_status_changed') {
    return `/projects/${projectId}/tasks`;
  }
  return `/projects/${projectId}`;
};

export const formatNotificationTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin >= 0 && diffMin < 1) return 'Just now';
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours}h ago`;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

export const PROJECT_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'deadline', label: 'Deadline (soonest)' },
  { value: 'title_asc', label: 'Title (A–Z)' },
  { value: 'title_desc', label: 'Title (Z–A)' },
  { value: 'team_size', label: 'Largest team' },
];

/** "React, Node.js, , react" -> ['React', 'Node.js'] (trim, drop empties, case-insensitive dedupe). */
export const parseCommaList = (value) => {
  const seen = new Set();
  const result = [];
  for (const part of String(value || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
};

export const formatProjectDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
};

export const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export const isProjectOwner = (project, user) => {
  if (!project || !user?._id) return false;
  const ownerId = typeof project.owner === 'object' ? project.owner?._id : project.owner;
  return Boolean(ownerId && ownerId === user._id);
};
