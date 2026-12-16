import mongoose from 'mongoose';
import Task, { TASK_PRIORITIES, TASK_STATUSES } from '../models/Task.js';
import Project from '../models/Project.js';
import { notifyUser } from '../utils/notifications.js';
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_SEARCH_LENGTH,
  badRequest,
  escapeRegExp,
  forbiddenError,
  notFoundError,
  parsePositiveIntParam,
  rejectOperatorKeys,
  requireStringParam,
} from '../utils/validation.js';

const PUBLIC_USER_FIELDS = 'fullName collegeName department yearOfStudy profilePicture';

const SORT_OPTIONS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  due_date: { dueDate: 1, createdAt: -1, _id: -1 },
};

const TASK_STATUS_LABELS = {
  todo: 'Todo',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const notifyTaskAssignment = async (task, project, actor) => {
  if (!task.assignedTo) return;
  if (task.assignedTo.toString() === actor._id.toString()) return;
  await notifyUser({
    recipient: task.assignedTo,
    title: 'New task assigned',
    message: `${actor.fullName} assigned you "${task.title}" in "${project.title}".`,
    type: 'task_assigned',
    relatedProject: project._id,
    relatedTask: task._id,
  });
};

const notifyTaskStatusChange = async (task, project, actor) => {
  const label = TASK_STATUS_LABELS[task.status] || task.status;
  const actorId = actor._id.toString();
  const recipients = new Set();

  if (project.owner.toString() !== actorId) {
    recipients.add(project.owner.toString());
  }
  if (task.assignedTo && task.assignedTo.toString() !== actorId) {
    recipients.add(task.assignedTo.toString());
  }

  await Promise.all(
    [...recipients].map((recipient) =>
      notifyUser({
        recipient,
        title: 'Task status updated',
        message: `${actor.fullName} marked "${task.title}" as ${label} in "${project.title}".`,
        type: 'task_status_changed',
        relatedProject: project._id,
        relatedTask: task._id,
      })
    )
  );
};

const populateTask = (query) =>
  query
    .populate('assignedTo', PUBLIC_USER_FIELDS)
    .populate('createdBy', PUBLIC_USER_FIELDS);

const getProjectRole = (project, userId) => {
  const uid = userId.toString();
  const ownerId =
    typeof project.owner === 'object' && project.owner._id
      ? project.owner._id.toString()
      : project.owner.toString();
  const isOwner = ownerId === uid;
  const members = Array.isArray(project.teamMembers) ? project.teamMembers : [];
  const isMember =
    isOwner ||
    members.some((m) => (typeof m === 'object' && m._id ? m._id.toString() : m.toString()) === uid);
  return { isOwner, isMember };
};

const isProjectTeamMember = (project, candidateId) => {
  const target = candidateId.toString();
  const ownerId =
    typeof project.owner === 'object' && project.owner._id
      ? project.owner._id.toString()
      : project.owner.toString();
  if (ownerId === target) return true;
  const members = Array.isArray(project.teamMembers) ? project.teamMembers : [];
  return members.some(
    (m) => (typeof m === 'object' && m._id ? m._id.toString() : m.toString()) === target
  );
};

const validateTaskPayload = (body = {}, project, { isCreate = false } = {}) => {
  const details = {};
  const data = {};

  if (body.title !== undefined) {
    if (typeof body.title !== 'string') {
      details.title = 'Task title must be a string';
    } else {
      const trimmed = body.title.trim();
      if (!trimmed) {
        details.title = 'Task title is required';
      } else if (trimmed.length < 2) {
        details.title = 'Task title must be at least 2 characters';
      } else if (trimmed.length > 140) {
        details.title = 'Task title must be at most 140 characters';
      } else {
        data.title = trimmed;
      }
    }
  } else if (isCreate) {
    details.title = 'Task title is required';
  }

  if (body.description !== undefined) {
    if (body.description === null) {
      data.description = '';
    } else if (typeof body.description !== 'string') {
      details.description = 'Description must be a string';
    } else {
      const trimmed = body.description.trim();
      if (trimmed.length > 2000) {
        details.description = 'Description must be at most 2000 characters';
      } else {
        data.description = trimmed;
      }
    }
  } else if (isCreate) {
    data.description = '';
  }

  if (body.priority !== undefined) {
    if (typeof body.priority !== 'string' || !TASK_PRIORITIES.includes(body.priority)) {
      details.priority = `Priority must be one of: ${TASK_PRIORITIES.join(', ')}`;
    } else {
      data.priority = body.priority;
    }
  } else if (isCreate) {
    data.priority = 'medium';
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !TASK_STATUSES.includes(body.status)) {
      details.status = `Status must be one of: ${TASK_STATUSES.join(', ')}`;
    } else {
      data.status = body.status;
    }
  } else if (isCreate) {
    data.status = 'todo';
  }

  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === '') {
      data.dueDate = null;
    } else if (typeof body.dueDate !== 'string' && !(body.dueDate instanceof Date)) {
      details.dueDate = 'Due date must be a valid date';
    } else {
      const parsed = new Date(body.dueDate);
      if (Number.isNaN(parsed.getTime())) {
        details.dueDate = 'Due date must be a valid date';
      } else {
        data.dueDate = parsed;
      }
    }
  }

  if (body.assignedTo !== undefined) {
    if (body.assignedTo === null || body.assignedTo === '') {
      data.assignedTo = null;
    } else if (typeof body.assignedTo !== 'string' || !mongoose.isValidObjectId(body.assignedTo)) {
      details.assignedTo = 'Assigned student must be a valid user ID';
    } else if (!isProjectTeamMember(project, body.assignedTo)) {
      details.assignedTo = 'Tasks can only be assigned to current project team members';
    } else {
      data.assignedTo = body.assignedTo;
    }
  }

  return { details, data };
};

// @desc  Create a task inside a project (project owner only)
// @route POST /api/projects/:projectId/tasks
// @access Private
export const createTask = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.projectId)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(req.params.projectId);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const { isOwner } = getProjectRole(project, req.user._id);
    if (!isOwner) {
      throw forbiddenError('Only the project owner can create tasks');
    }

    const { details, data } = validateTaskPayload(req.body, project, { isCreate: true });
    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const task = new Task({
      ...data,
      project: project._id,
      createdBy: req.user._id,
    });
    await task.save();

    await notifyTaskAssignment(task, project, req.user);

    const populated = await populateTask(Task.findById(task._id));
    res.status(201).json({ success: true, task: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  List & filter tasks for a project (project owner or team members only)
// @route GET /api/projects/:projectId/tasks
// @access Private
export const listProjectTasks = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.projectId)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(req.params.projectId)
      .populate('owner', PUBLIC_USER_FIELDS)
      .populate('teamMembers', PUBLIC_USER_FIELDS);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const { isMember } = getProjectRole(project, req.user._id);
    if (!isMember) {
      throw forbiddenError('Only project members can view project tasks');
    }

    const details = {};
    rejectOperatorKeys(req.query, details);

    const status = requireStringParam(req.query.status, 'status', details);
    const assignedTo = requireStringParam(req.query.assignedTo, 'assignedTo', details);
    const priority = requireStringParam(req.query.priority, 'priority', details);
    const search = requireStringParam(req.query.search, 'search', details);
    const sortParam = requireStringParam(req.query.sort, 'sort', details);

    if (status !== undefined && status.trim() !== '' && !TASK_STATUSES.includes(status.trim())) {
      details.status = `status must be one of: ${TASK_STATUSES.join(', ')}`;
    }
    if (
      priority !== undefined &&
      priority.trim() !== '' &&
      !TASK_PRIORITIES.includes(priority.trim())
    ) {
      details.priority = `priority must be one of: ${TASK_PRIORITIES.join(', ')}`;
    }
    if (search !== undefined && search.length > MAX_SEARCH_LENGTH) {
      details.search = `search must be at most ${MAX_SEARCH_LENGTH} characters`;
    }

    let sortKey = 'newest';
    if (sortParam !== undefined && sortParam.trim() !== '') {
      const normalized = sortParam.trim();
      if (!(normalized in SORT_OPTIONS)) {
        details.sort = `sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}`;
      } else {
        sortKey = normalized;
      }
    }

    let assigneeFilter;
    let hasAssigneeFilter = false;
    if (assignedTo !== undefined && assignedTo.trim() !== '') {
      const trimmed = assignedTo.trim();
      hasAssigneeFilter = true;
      if (trimmed === 'me') {
        assigneeFilter = req.user._id;
      } else if (trimmed === 'unassigned') {
        assigneeFilter = null;
      } else if (!mongoose.isValidObjectId(trimmed)) {
        details.assignedTo = 'assignedTo must be a valid user id, "me", or "unassigned"';
      } else {
        assigneeFilter = trimmed;
      }
    }

    const page = Math.max(1, parsePositiveIntParam(req.query.page, 'page', 1, details));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, parsePositiveIntParam(req.query.limit, 'limit', DEFAULT_LIMIT, details))
    );

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const filter = { project: project._id };
    if (status?.trim()) {
      filter.status = status.trim();
    }
    if (priority?.trim()) {
      filter.priority = priority.trim();
    }
    if (hasAssigneeFilter) {
      filter.assignedTo = assigneeFilter;
    }
    if (search?.trim()) {
      filter.title = new RegExp(escapeRegExp(search.trim()), 'i');
    }

    const [total, tasks, todoCount, inProgressCount, completedCount] = await Promise.all([
      Task.countDocuments(filter),
      populateTask(
        Task.find(filter)
          .sort(SORT_OPTIONS[sortKey])
          .skip((page - 1) * limit)
          .limit(limit)
      ),
      Task.countDocuments({ project: project._id, status: 'todo' }),
      Task.countDocuments({ project: project._id, status: 'in_progress' }),
      Task.countDocuments({ project: project._id, status: 'completed' }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    res.json({
      success: true,
      project,
      tasks,
      summary: {
        total: todoCount + inProgressCount + completedCount,
        todo: todoCount,
        in_progress: inProgressCount,
        completed: completedCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Get a single task (project owner or team members only)
// @route GET /api/tasks/:id
// @access Private
export const getTaskById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Task not found');
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      throw notFoundError('Task not found');
    }

    const project = await Project.findById(task.project);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const { isMember } = getProjectRole(project, req.user._id);
    if (!isMember) {
      throw forbiddenError('You do not have permission to view this task');
    }

    const populated = await populateTask(Task.findById(task._id));
    res.json({ success: true, task: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Update a task (owner: full update; team member: status only on assigned/unassigned tasks)
// @route PUT /api/tasks/:id
// @access Private
export const updateTask = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Task not found');
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      throw notFoundError('Task not found');
    }

    const project = await Project.findById(task.project);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const { isOwner, isMember } = getProjectRole(project, req.user._id);
    if (!isMember) {
      throw forbiddenError('You do not have permission to access this task');
    }

    const body = req.body || {};
    const ownerOnlyFields = ['title', 'description', 'priority', 'dueDate', 'assignedTo'];

    if (!isOwner) {
      const attemptingRestricted = ownerOnlyFields.some((field) => body[field] !== undefined);
      if (attemptingRestricted) {
        throw forbiddenError('Only the project owner can edit task details or assignments');
      }

      if (
        task.assignedTo &&
        task.assignedTo.toString() !== req.user._id.toString()
      ) {
        throw forbiddenError('You can only update the status of tasks assigned to you');
      }

      if (body.status === undefined) {
        throw badRequest('Status is required');
      }
      if (typeof body.status !== 'string' || !TASK_STATUSES.includes(body.status)) {
        throw badRequest('Validation failed', {
          status: `Status must be one of: ${TASK_STATUSES.join(', ')}`,
        });
      }

      const previousStatus = task.status;
      task.status = body.status;
      await task.save();
      if (previousStatus !== task.status) {
        await notifyTaskStatusChange(task, project, req.user);
      }
      const populated = await populateTask(Task.findById(task._id));
      return res.json({ success: true, task: populated });
    }

    const { details, data } = validateTaskPayload(body, project, { isCreate: false });
    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const updatable = ['title', 'description', 'priority', 'dueDate', 'assignedTo', 'status'];
    const hasChanges = updatable.some((field) => field in data);
    if (!hasChanges) {
      throw badRequest('No valid task fields provided', {
        task: `Provide at least one of: ${updatable.join(', ')}`,
      });
    }

    const previousAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    const previousStatus = task.status;

    for (const field of updatable) {
      if (field in data) {
        task[field] = data[field];
      }
    }

    await task.save();

    const nextAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    if (nextAssignee && nextAssignee !== previousAssignee) {
      await notifyTaskAssignment(task, project, req.user);
    }
    if (task.status !== previousStatus) {
      await notifyTaskStatusChange(task, project, req.user);
    }

    const populated = await populateTask(Task.findById(task._id));
    res.json({ success: true, task: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Update a task's status (owner or assigned team member)
// @route PATCH /api/tasks/:id/status
// @access Private
export const updateTaskStatus = async (req, res, next) => {
  req.body = { status: req.body?.status };
  return updateTask(req, res, next);
};

// @desc  Assign or unassign a task (project owner only)
// @route PATCH /api/tasks/:id/assign
// @access Private
export const assignTask = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Task not found');
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      throw notFoundError('Task not found');
    }

    const project = await Project.findById(task.project);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const { isOwner } = getProjectRole(project, req.user._id);
    if (!isOwner) {
      throw forbiddenError('Only the project owner can assign tasks');
    }

    const assignedTo = req.body?.assignedTo;
    if (assignedTo === undefined) {
      throw badRequest('Validation failed', { assignedTo: 'assignedTo field is required' });
    }

    const { details, data } = validateTaskPayload({ assignedTo }, project, { isCreate: false });
    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const previousAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    task.assignedTo = data.assignedTo;
    await task.save();

    const nextAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    if (nextAssignee && nextAssignee !== previousAssignee) {
      await notifyTaskAssignment(task, project, req.user);
    }

    const populated = await populateTask(Task.findById(task._id));
    res.json({ success: true, task: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Delete a task (project owner only)
// @route DELETE /api/tasks/:id
// @access Private
export const deleteTask = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Task not found');
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      throw notFoundError('Task not found');
    }

    const project = await Project.findById(task.project);
    if (!project) {
      throw notFoundError('Project not found');
    }

    const { isOwner } = getProjectRole(project, req.user._id);
    if (!isOwner) {
      throw forbiddenError('Only the project owner can delete tasks');
    }

    await Task.deleteOne({ _id: task._id });
    res.json({ success: true, message: 'Task deleted successfully' });
  } catch (err) {
    next(err);
  }
};
