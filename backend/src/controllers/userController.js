import mongoose from 'mongoose';
import User from '../models/User.js';

const MAX_SEARCH_LENGTH = 100;
const MAX_LIST_ITEM_LENGTH = 50;
const MAX_LIST_ITEMS = 20;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 12;

// The only fields a profile update may ever touch. Everything else in the
// payload — role, email, password, _id, timestamps, __v — is ignored, so a
// client can never escalate privileges or seize another identity.
const UPDATABLE_FIELDS = [
  'fullName',
  'collegeName',
  'department',
  'yearOfStudy',
  'skills',
  'interests',
  'profilePicture',
  'bio',
];

const badRequest = (message, details) => {
  const err = new Error(message);
  err.statusCode = 400;
  if (details) err.details = details;
  return err;
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Strict query/body coercion: every client-supplied value must be a plain
 * string. Objects/arrays (e.g. ?year[$gt]=0) are rejected with 400, which
 * closes NoSQL operator injection before any filter is built.
 */
const requireStringParam = (value, name, details) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    details[name] = `${name} must be a string`;
    return undefined;
  }
  return value;
};

/** Parse a pagination param: absent -> default, non-numeric -> 400 detail. */
const parsePositiveIntParam = (value, name, fallback, details) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    details[name] = `${name} must be a number`;
    return fallback;
  }
  return parsed;
};

/** Normalize a skills/interests list: trim, drop empties, dedupe (case-insensitive, keep first casing). */
const normalizeStringList = (value) => {
  const seen = new Set();
  const result = [];
  for (const item of value) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
};

/**
 * Fields safe to show other students. Email and role are deliberately
 * excluded: emails must not be harvestable, and teacher/admin accounts
 * must not be enumerable for targeting.
 */
const PUBLIC_FIELDS = [
  '_id',
  'fullName',
  'collegeName',
  'department',
  'yearOfStudy',
  'skills',
  'interests',
  'profilePicture',
  'bio',
  'createdAt',
  'updatedAt',
];

const toPublicProfile = (user) => {
  if (!user) return null;
  const obj = typeof user.toObject === 'function' ? user.toObject() : user;
  const profile = {};
  for (const field of PUBLIC_FIELDS) {
    profile[field] = obj[field];
  }
  return profile;
};

/**
 * Validate a partial profile update payload against UPDATABLE_FIELDS.
 * Returns { details, updates } — updates holds only validated, normalized
 * values for fields that were present in the payload.
 */
const validateProfileUpdates = (body = {}) => {
  const details = {};
  const updates = {};

  const stringRules = {
    fullName: { max: 100, required: true },
    collegeName: { max: 200 },
    department: { max: 100 },
    bio: { max: 500 },
    profilePicture: { max: 2048 },
  };

  for (const [field, rule] of Object.entries(stringRules)) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string') {
      details[field] = `${field} must be a string`;
      continue;
    }
    const value = body[field].trim();
    if (rule.required && !value) {
      details[field] = `${field} is required`;
      continue;
    }
    if (value.length > rule.max) {
      details[field] = `${field} must be at most ${rule.max} characters`;
      continue;
    }
    updates[field] = value;
  }

  if (updates.profilePicture) {
    let valid = false;
    try {
      valid = new URL(updates.profilePicture).protocol === 'https:';
    } catch {
      valid = false;
    }
    if (!valid) {
      details.profilePicture = 'Profile picture must be a valid https URL';
      delete updates.profilePicture;
    }
  }

  if (body.yearOfStudy !== undefined) {
    if (body.yearOfStudy === null) {
      updates.yearOfStudy = null; // clear
    } else if (
      !Number.isInteger(body.yearOfStudy) ||
      body.yearOfStudy < 1 ||
      body.yearOfStudy > 4
    ) {
      details.yearOfStudy = 'Year of study must be between 1 and 4';
    } else {
      updates.yearOfStudy = body.yearOfStudy;
    }
  }

  for (const field of ['skills', 'interests']) {
    if (body[field] === undefined) continue;
    if (!Array.isArray(body[field]) || !body[field].every((item) => typeof item === 'string')) {
      details[field] = `${field} must be an array of strings`;
      continue;
    }
    const normalized = normalizeStringList(body[field]);
    if (normalized.length > MAX_LIST_ITEMS) {
      details[field] = `${field} must have at most ${MAX_LIST_ITEMS} items`;
      continue;
    }
    if (normalized.some((item) => item.length > MAX_LIST_ITEM_LENGTH)) {
      details[field] = `${field} items must be at most ${MAX_LIST_ITEM_LENGTH} characters each`;
      continue;
    }
    updates[field] = normalized;
  }

  return { details, updates };
};

// @desc  Update the caller's own profile
// @route PUT /api/users/me
// @access Private
export const updateMyProfile = async (req, res, next) => {
  try {
    const { details, updates } = validateProfileUpdates(req.body);

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    if (Object.keys(updates).length === 0) {
      throw badRequest('No valid profile fields provided', {
        profile: `Provide at least one of: ${UPDATABLE_FIELDS.join(', ')}`,
      });
    }

    // Identity comes solely from the verified token (protect loaded
    // req.user). Persist via assignment + save() so Mongoose validators
    // and the pre('save') hook run — never findByIdAndUpdate.
    // validateModifiedOnly: protect never selects the password hash, so a
    // full-document validate would fail the unloaded `password` required
    // path. Validating only modified paths still checks every field we set.
    for (const [field, value] of Object.entries(updates)) {
      req.user[field] = value;
    }
    await req.user.save({ validateModifiedOnly: true });

    res.json({ success: true, user: req.user });
  } catch (err) {
    next(err);
  }
};

// @desc  Get the caller's own full profile (includes email)
// @route GET /api/users/me
// @access Private
export const getMyProfile = async (req, res) => {
  res.json({ success: true, user: req.user });
};

// @desc  Get another student's public profile
// @route GET /api/users/:id
// @access Private (signed-in students only)
export const getUserById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    const user = await User.findById(req.params.id).select('-email -role');
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    res.json({ success: true, user: toPublicProfile(user) });
  } catch (err) {
    next(err);
  }
};

// @desc  Discover students with search, filters, and pagination
// @route GET /api/users?search=&college=&department=&skills=&interests=&year=&page=&limit=
// @access Private (signed-in students only)
export const listUsers = async (req, res, next) => {
  try {
    const details = {};

    // Reject operator-style keys outright (?year[$gt]=0). Express 5's
    // default 'simple' query parser keeps them as literal keys, but if the
    // parser is ever switched to 'extended' they would nest into objects —
    // either way they are malformed input, not valid filters.
    for (const key of Object.keys(req.query)) {
      if (key.includes('[') || key.includes(']')) {
        details[key] = 'Invalid query parameter';
      }
    }

    const search = requireStringParam(req.query.search, 'search', details);
    const college = requireStringParam(req.query.college, 'college', details);
    const department = requireStringParam(req.query.department, 'department', details);
    const skillsParam = requireStringParam(req.query.skills, 'skills', details);
    const interestsParam = requireStringParam(req.query.interests, 'interests', details);
    const yearParam = requireStringParam(req.query.year, 'year', details);

    if (search !== undefined && search.length > MAX_SEARCH_LENGTH) {
      details.search = `search must be at most ${MAX_SEARCH_LENGTH} characters`;
    }
    if (college !== undefined && college.length > MAX_SEARCH_LENGTH) {
      details.college = `college must be at most ${MAX_SEARCH_LENGTH} characters`;
    }
    if (department !== undefined && department.length > MAX_SEARCH_LENGTH) {
      details.department = `department must be at most ${MAX_SEARCH_LENGTH} characters`;
    }

    let year;
    if (yearParam !== undefined && yearParam.trim() !== '') {
      const parsedYear = Number(yearParam);
      if (!Number.isInteger(parsedYear) || parsedYear < 1 || parsedYear > 4) {
        details.year = 'year must be between 1 and 4';
      } else {
        year = parsedYear;
      }
    }

    const parseList = (value, name) => {
      if (value === undefined) return [];
      const items = value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (items.some((item) => item.length > MAX_LIST_ITEM_LENGTH)) {
        details[name] = `${name} items must be at most ${MAX_LIST_ITEM_LENGTH} characters each`;
      }
      return items;
    };
    const skills = parseList(skillsParam, 'skills');
    const interests = parseList(interestsParam, 'interests');

    const page = Math.max(
      1,
      parsePositiveIntParam(req.query.page, 'page', 1, details)
    );
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(
        1,
        parsePositiveIntParam(req.query.limit, 'limit', DEFAULT_LIMIT, details)
      )
    );

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const filter = { _id: { $ne: req.user._id } };

    const trimmedSearch = search?.trim();
    if (trimmedSearch) {
      const pattern = new RegExp(escapeRegExp(trimmedSearch), 'i');
      filter.$or = [
        { fullName: pattern },
        { collegeName: pattern },
        { department: pattern },
      ];
    }

    if (college?.trim()) {
      filter.collegeName = new RegExp(escapeRegExp(college.trim()), 'i');
    }
    if (department?.trim()) {
      filter.department = new RegExp(escapeRegExp(department.trim()), 'i');
    }

    if (year !== undefined) {
      filter.yearOfStudy = year;
    }

    // Students must have ALL listed skills/interests (case-insensitive).
    // Each value becomes its own anchored, escaped $elemMatch clause,
    // combined with $and so multiple values don't overwrite each other.
    const exactMatch = (value) => new RegExp(`^${escapeRegExp(value)}$`, 'i');
    const andClauses = [
      ...skills.map((skill) => ({ skills: { $elemMatch: { $regex: exactMatch(skill) } } })),
      ...interests.map((interest) => ({
        interests: { $elemMatch: { $regex: exactMatch(interest) } },
      })),
    ];
    if (andClauses.length > 0) {
      filter.$and = andClauses;
    }

    const total = await User.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const users = await User.find(filter)
      .select('-email -role')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      success: true,
      users: users.map(toPublicProfile),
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
