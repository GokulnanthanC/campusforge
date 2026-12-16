import jwt from 'jsonwebtoken';

/**
 * Centralized error handler. Controllers forward errors with next(err);
 * this middleware is the single place that decides what the client sees.
 *
 * Rules:
 * - Mongoose ValidationError -> 400 with per-field details
 * - Mongo duplicate key (11000) -> 409 (e.g. email already registered)
 * - JWT errors (bad signature, expired) -> 401
 * - Errors carrying a statusCode pass through with their message
 * - Everything else -> generic 500; the real error is logged server-side
 *   and only exposed in development. Raw err.message never reaches clients.
 */
const errorHandler = (err, req, res, next) => {
  // Mongoose validation failure.
  if (err.name === 'ValidationError') {
    const details = {};
    for (const [field, fieldError] of Object.entries(err.errors || {})) {
      details[field] = fieldError.message;
    }
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      details,
    });
  }

  // Mongoose invalid ObjectId / cast error.
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier format.',
    });
  }

  // MongoDB unique-index violation (duplicate email etc.).
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0];
    return res.status(409).json({
      success: false,
      message: field ? `${field} already exists` : 'Duplicate value. Already exists.',
    });
  }

  // JWT verification failures (invalid signature, expired, malformed).
  if (err instanceof jwt.JsonWebTokenError) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }

  // Application errors that carry their own status code and message.
  if (err.statusCode) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  // Unexpected errors: log the real thing, return something generic.
  console.error(err);
  return res.status(500).json({
    success: false,
    message:
      process.env.NODE_ENV === 'development'
        ? err.message
        : 'Something went wrong. Please try again later.',
  });
};

/** 404 for API routes that don't exist. Named so it reads well in app.js. */
const notFound = (req, res, next) => {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.statusCode = 404;
  next(err);
};

export { errorHandler, notFound };
