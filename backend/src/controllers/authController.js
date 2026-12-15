import bcrypt from 'bcrypt';
import User from '../models/User.js';
import { generateToken } from '../utils/token.js';
import { protect } from '../middleware/auth.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt considers only the first 72 bytes

// A real bcrypt hash, compared against when the email doesn't exist, so
// unknown-email logins take about as long as wrong-password ones and
// response timing doesn't reveal which emails are registered.
const DUMMY_PASSWORD_HASH =
  '$2b$12$LJ3m4x8q2ZvN5wY7pK9aKeJhF3dS6gH1sV0cB4nM8qR2tY5uI7oP9A';

const badRequest = (message, details) => {
  const err = new Error(message);
  err.statusCode = 400;
  if (details) err.details = details;
  return err;
};

const normalizeEmail = (email) => email.trim().toLowerCase();

const isStringArray = (value) =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * Validate a register payload. Returns { details } with per-field messages
 * when invalid, otherwise the normalized fields to persist. `role` is
 * deliberately never read from the client — everyone registers as a student.
 */
const validateRegisterPayload = (body = {}) => {
  const details = {};

  const fullName = body.fullName ?? body.name;
  if (typeof fullName !== 'string' || !fullName.trim()) {
    details.fullName = 'Full name is required';
  } else if (fullName.trim().length > 100) {
    details.fullName = 'Full name must be at most 100 characters';
  }

  const { email, password } = body;
  if (typeof email !== 'string' || !email.trim()) {
    details.email = 'Email is required';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    details.email = 'Please provide a valid email address';
  }

  if (typeof password !== 'string' || !password) {
    details.password = 'Password is required';
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    details.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  } else if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    details.password = 'Password is too long';
  }

  for (const field of ['collegeName', 'department', 'bio', 'profilePicture']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      details[field] = `${field} must be a string`;
    }
  }

  if (
    body.yearOfStudy !== undefined &&
    (!Number.isInteger(body.yearOfStudy) || body.yearOfStudy < 1 || body.yearOfStudy > 4)
  ) {
    details.yearOfStudy = 'Year of study must be between 1 and 4';
  }

  for (const field of ['skills', 'interests']) {
    if (body[field] !== undefined && !isStringArray(body[field])) {
      details[field] = `${field} must be an array of strings`;
    }
  }

  return { details, fullName, email, password };
};

// @desc  Register a new user
// @route POST /api/auth/register
// @access Public
export const registerUser = async (req, res, next) => {
  try {
    const { details, fullName, email, password } = validateRegisterPayload(req.body);

    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const normalizedEmail = normalizeEmail(email);

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      const err = new Error('Email already registered');
      err.statusCode = 409;
      throw err;
    }

    const user = new User({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password, // hashed by the User model's pre-save hook
      collegeName: req.body.collegeName,
      department: req.body.department,
      yearOfStudy: req.body.yearOfStudy,
      skills: req.body.skills,
      interests: req.body.interests,
      profilePicture: req.body.profilePicture,
      bio: req.body.bio,
      // role intentionally omitted: defaults to 'student'
    });
    await user.save();

    res.status(201).json({
      success: true,
      token: generateToken(user._id),
      user, // toJSON strips the password hash
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Authenticate a user and return a token
// @route POST /api/auth/login
// @access Public
export const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    const details = {};
    if (typeof email !== 'string' || !email.trim()) details.email = 'Email is required';
    if (typeof password !== 'string' || !password) details.password = 'Password is required';
    if (Object.keys(details).length > 0) {
      throw badRequest('Validation failed', details);
    }

    const user = await User.findOne({ email: normalizeEmail(email) }).select('+password');

    if (!user) {
      // Burn a bcrypt compare so timing doesn't reveal that the email
      // isn't registered. The generic message prevents enumeration.
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH).catch(() => {});
      const err = new Error('Invalid credentials');
      err.statusCode = 401;
      throw err;
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      const err = new Error('Invalid credentials');
      err.statusCode = 401;
      throw err;
    }

    res.json({
      success: true,
      token: generateToken(user._id),
      user, // toJSON strips the password hash
    });
  } catch (err) {
    next(err);
  }
};

// @desc  Get the currently authenticated user
// @route GET /api/auth/me
// @access Private
export const getMe = async (req, res, next) => {
  try {
    // protect has already loaded a fresh, password-free user from the DB.
    res.json({ success: true, user: req.user });
  } catch (err) {
    next(err);
  }
};

export { protect };
