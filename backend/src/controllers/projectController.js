import mongoose from 'mongoose';
import Project, { PROJECT_STATUSES } from '../models/Project.js';
import JoinRequest from '../models/JoinRequest.js';
import Task from '../models/Task.js';
import Notification from '../models/Notification.js';
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_LIST_ITEM_LENGTH,
  MAX_LIST_ITEMS,
  MAX_SEARCH_LENGTH,
  badRequest,
  escapeRegExp,
  forbiddenError,
  normalizeStringList,
  notFoundError,
  parseCommaQueryList,
  parsePositiveIntParam,
  rejectOperatorKeys,
  requireStringParam,
} from '../utils/validation.js';

const PUBLIC_USER_FIELDS = 'fullName collegeName department yearOfStudy profilePicture';

const UPDATABLE_FIELDS = [
  'title',
  'description',
  'category',
  'requiredSkills',
  'techStack',
  'teamSize',
  'status',
  'deadline',
];

const SORT_OPTIONS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  deadline: { deadline: 1, createdAt: -1, _id: -1 },
  title_asc: { title: 1, _id: 1 },
  title_desc: { title: -1, _id: -1 },
  team_size: { teamSize: -1, createdAt: -1, _id: -1 },
};

const populateProject = (query) =>
  query
    .populate('owner', PUBLIC_USER_FIELDS)
    .populate('teamMembers', PUBLIC_USER_FIELDS);

/**
 * Validate project create/update body fields.
 * In create mode (`isCreate = true`), required fields must be present and
 * sensible defaults are applied for optional fields like `teamSize` and `status`.
 */
const validateProjectPayload = (body = {}, { isCreate = false, minTeamSize = 1 } = {}) => {
  const details = {};
  const data = {};

  const stringRules = {
    title: { min: 3, max: 120, required: isCreate, label: 'Project title' },
    description: { min: 10, max: 2000, required: isCreate, label: 'Description' },
    category: { min: 1, max: 60, required: isCreate, label: 'Category' },
  };

  for (const [field, rule] of Object.entries(stringRules)) {
    const raw = body[field];
    if (raw === undefined) {
      if (rule.required) {
        details[field] = `${rule.label} is required`;
      }
      continue;
    }
    if (typeof raw !== 'string') {
      details[field] = `${rule.label} must be a string`;
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      details[field] = `${rule.label} is required`;
      continue;
    }
    if (trimmed.length < rule.min) {
      details[field] = `${rule.label} must be at least ${rule.min} characters`;
      continue;
    }
    if (trimmed.length > rule.max) {
      details[field] = `${rule.label} must be at most ${rule.max} characters`;
      continue;
    }
    data[field] = trimmed;
  }

  for (const field of ['requiredSkills', 'techStack']) {
    const raw = body[field];
    if (raw === undefined) continue;
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string')) {
      details[field] = `${field} must be an array of strings`;
      continue;
    }
    const normalized = normalizeStringList(raw);
    if (normalized.length > MAX_LIST_ITEMS) {
      details[field] = `${field} must have at most ${MAX_LIST_ITEMS} items`;
      continue;
    }
    if (normalized.some((item) => item.length > MAX_LIST_ITEM_LENGTH)) {
      details[field] = `${field} items must be at most ${MAX_LIST_ITEM_LENGTH} characters each`;
      continue;
    }
    data[field] = normalized;
  }

  if (body.teamSize !== undefined) {
    const parsedSize =
      typeof body.teamSize === 'number' ? body.teamSize : Number(body.teamSize);
    if (
      body.teamSize === '' ||
      body.teamSize === null ||
      typeof body.teamSize === 'boolean' ||
      !Number.isInteger(parsedSize) ||
      parsedSize < 1 ||
      parsedSize > 20
    ) {
      details.teamSize = 'Team size must be a whole number between 1 and 20';
    } else if (parsedSize < minTeamSize) {
      details.teamSize = `Team size cannot be less than current team members (${minTeamSize})`;
    } else {
      data.teamSize = parsedSize;
    }
  } else if (isCreate) {
    data.teamSize = 4;
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !PROJECT_STATUSES.includes(body.status)) {
      details.status = `Status must be one of: ${PROJECT_STATUSES.join(', ')}`;
    } else {
      data.status = body.status;
    }
  } else if (isCreate) {
    data.status = 'open';
  }

  if (body.deadline !== undefined) {
    if (body.deadline === null || body.deadline === '') {
      data.deadline = null;
    } else if (typeof body.deadline !== 'string' && !(body.deadline instanceof Date)) {
      details.deadline = 'Deadline must be a valid date';
    } else {
      const parsedDate = new Date(body.deadline);
      if (Number.isNaN(parsedDate.getTime())) {
        details.deadline = 'Deadline must be a valid date';
      } else {
        data.deadline = parsedDate;
      }
    }
  }

  return { details, data };
};

// @desc  Create a new project
// @route POST /api/projects
// @access Private
export const createProject = async (req, res, next) => {
  try {
    const { details, data } = validateProjectPayload(req.body, { isCreate: true });
    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    // Owner and initial team membership always come from the authenticated user.
    const project = new Project({
      ...data,
      owner: req.user._id,
      teamMembers: [req.user._id],
    });
    await project.save();

    const populated = await populateProject(Project.findById(project._id));
    res.status(201).json({ success: true, project: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Browse, search, filter, sort, and paginate projects
// @route GET /api/projects
// @access Private
export const listProjects = async (req, res, next) => {
  try {
    const details = {};
    rejectOperatorKeys(req.query, details);

    const search = requireStringParam(req.query.search, 'search', details);
    const category = requireStringParam(req.query.category, 'category', details);
    const technologyParam = requireStringParam(req.query.technology, 'technology', details);
    const skillsParam = requireStringParam(req.query.skills, 'skills', details);
    const status = requireStringParam(req.query.status, 'status', details);
    const ownerParam = requireStringParam(req.query.owner, 'owner', details);
    const mineParam = requireStringParam(req.query.mine, 'mine', details);
    const sortParam = requireStringParam(req.query.sort, 'sort', details);

    if (search !== undefined && search.length > MAX_SEARCH_LENGTH) {
      details.search = `search must be at most ${MAX_SEARCH_LENGTH} characters`;
    }
    if (category !== undefined && category.length > 60) {
      details.category = 'category must be at most 60 characters';
    }
    if (status !== undefined && status.trim() !== '' && !PROJECT_STATUSES.includes(status.trim())) {
      details.status = `status must be one of: ${PROJECT_STATUSES.join(', ')}`;
    }

    let sortKey = 'newest';
    if (sortParam !== undefined && sortParam.trim() !== '') {
      const normalizedSort = sortParam.trim();
      if (!(normalizedSort in SORT_OPTIONS)) {
        details.sort = `sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}`;
      } else {
        sortKey = normalizedSort;
      }
    }

    let ownerFilter;
    if (ownerParam !== undefined && ownerParam.trim() !== '') {
      const trimmedOwner = ownerParam.trim();
      if (trimmedOwner === 'me') {
        ownerFilter = req.user._id;
      } else if (!mongoose.isValidObjectId(trimmedOwner)) {
        details.owner = 'owner must be a valid user id or "me"';
      } else {
        ownerFilter = trimmedOwner;
      }
    }

    const technologies = parseCommaQueryList(technologyParam, 'technology', details);
    const requiredSkills = parseCommaQueryList(skillsParam, 'skills', details);

    const page = Math.max(1, parsePositiveIntParam(req.query.page, 'page', 1, details));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, parsePositiveIntParam(req.query.limit, 'limit', DEFAULT_LIMIT, details))
    );

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const filter = {};

    const trimmedSearch = search?.trim();
    if (trimmedSearch) {
      filter.title = new RegExp(escapeRegExp(trimmedSearch), 'i');
    }

    if (category?.trim()) {
      filter.category = new RegExp(`^${escapeRegExp(category.trim())}$`, 'i');
    }

    if (status?.trim()) {
      filter.status = status.trim();
    }

    if (ownerFilter) {
      filter.owner = ownerFilter;
    } else if (mineParam === 'true') {
      filter.$or = [{ owner: req.user._id }, { teamMembers: req.user._id }];
    }

    const exactMatch = (value) => new RegExp(`^${escapeRegExp(value)}$`, 'i');
    const andClauses = [
      ...technologies.map((tech) => ({ techStack: { $elemMatch: { $regex: exactMatch(tech) } } })),
      ...requiredSkills.map((skill) => ({
        requiredSkills: { $elemMatch: { $regex: exactMatch(skill) } },
      })),
    ];
    if (andClauses.length > 0) {
      filter.$and = andClauses;
    }

    const total = await Project.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const projects = await populateProject(
      Project.find(filter)
        .sort(SORT_OPTIONS[sortKey])
        .skip((page - 1) * limit)
        .limit(limit)
    );

    res.json({
      success: true,
      projects,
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

// @desc  Get a single project by id
// @route GET /api/projects/:id
// @access Private
export const getProjectById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Project not found');
    }

    const project = await populateProject(Project.findById(req.params.id));
    if (!project) {
      throw notFoundError('Project not found');
    }

    const ownerId =
      typeof project.owner === 'object' && project.owner?._id
        ? project.owner._id.toString()
        : String(project.owner);
    const isOwner = ownerId === req.user._id.toString();

    const [myJoinRequest, pendingRequestCount] = await Promise.all([
      isOwner
        ? Promise.resolve(null)
        : JoinRequest.findOne({ project: project._id, student: req.user._id }).select(
            '_id status message requestedAt'
          ),
      isOwner
        ? JoinRequest.countDocuments({ project: project._id, status: 'pending' })
        : Promise.resolve(0),
    ]);

    res.json({
      success: true,
      project,
      myJoinRequest,
      pendingRequestCount,
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Update a project (project owner only)
// @route PUT /api/projects/:id
// @access Private
export const updateProject = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      throw notFoundError('Project not found');
    }

    if (project.owner.toString() !== req.user._id.toString()) {
      throw forbiddenError('Only the project owner can edit this project');
    }

    const minTeamSize = Array.isArray(project.teamMembers) ? Math.max(1, project.teamMembers.length) : 1;
    const { details, data } = validateProjectPayload(req.body, {
      isCreate: false,
      minTeamSize,
    });

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    if (Object.keys(data).length === 0) {
      throw badRequest('No valid project fields provided', {
        project: `Provide at least one of: ${UPDATABLE_FIELDS.join(', ')}`,
      });
    }

    for (const field of UPDATABLE_FIELDS) {
      if (field in data) {
        project[field] = data[field];
      }
    }

    await project.save();

    const populated = await populateProject(Project.findById(project._id));
    res.json({ success: true, project: populated });
  } catch (err) {
    next(err);
  }
};

// @desc  Delete a project (project owner only)
// @route DELETE /api/projects/:id
// @access Private
export const deleteProject = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw notFoundError('Project not found');
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      throw notFoundError('Project not found');
    }

    if (project.owner.toString() !== req.user._id.toString()) {
      throw forbiddenError('Only the project owner can delete this project');
    }

    await Notification.deleteMany({ relatedProject: project._id });
    await Task.deleteMany({ project: project._id });
    await JoinRequest.deleteMany({ project: project._id });
    await Project.deleteOne({ _id: project._id });
    res.json({ success: true, message: 'Project deleted successfully' });
  } catch (err) {
    next(err);
  }
};
