export const MAX_SEARCH_LENGTH = 100;
export const MAX_LIST_ITEM_LENGTH = 50;
export const MAX_LIST_ITEMS = 20;
export const MAX_LIMIT = 50;
export const DEFAULT_LIMIT = 12;

export const badRequest = (message, details) => {
  const err = new Error(message);
  err.statusCode = 400;
  if (details) err.details = details;
  return err;
};

export const notFoundError = (message = 'Resource not found') => {
  const err = new Error(message);
  err.statusCode = 404;
  return err;
};

export const forbiddenError = (message = 'You do not have permission to perform this action') => {
  const err = new Error(message);
  err.statusCode = 403;
  return err;
};

export const conflictError = (message = 'Resource conflict') => {
  const err = new Error(message);
  err.statusCode = 409;
  return err;
};

export const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Reject operator-style query keys outright (e.g. ?teamSize[$gt]=0) to
 * block NoSQL operator injection regardless of query parser settings.
 */
export const rejectOperatorKeys = (query, details) => {
  for (const key of Object.keys(query || {})) {
    if (key.includes('[') || key.includes(']')) {
      details[key] = 'Invalid query parameter';
    }
  }
};

/**
 * Strict query/body coercion: every client-supplied query param must be a
 * plain string. Objects/arrays are rejected with 400.
 */
export const requireStringParam = (value, name, details) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    details[name] = `${name} must be a string`;
    return undefined;
  }
  return value;
};

/** Parse a pagination param: absent -> default, non-numeric -> 400 detail. */
export const parsePositiveIntParam = (value, name, fallback, details) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    details[name] = `${name} must be a number`;
    return fallback;
  }
  return parsed;
};

/** Normalize a string list: trim, drop empties, dedupe (case-insensitive, keep first casing). */
export const normalizeStringList = (value) => {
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

/** Parse a comma-separated query parameter into validated non-empty items. */
export const parseCommaQueryList = (value, name, details) => {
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
