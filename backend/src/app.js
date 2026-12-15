import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const app = express();

// CORS: only the configured frontend origin(s) may call the API from a
// browser. CLIENT_URL can hold a comma-separated allowlist.
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // No Origin header (curl, server-to-server, tests) is allowed through.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting on auth endpoints (skipped in tests so the suite stays fast).
// A general cap for register, plus a stricter one against login guessing.
const isTest = process.env.NODE_ENV === 'test';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { success: false, message: 'Too many attempts. Please try again later.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { success: false, message: 'Too many login attempts. Please try again later.' },
});

// Health check route
app.get('/api/health', healthRoutes);

// Auth routes
app.use('/api/auth', authLimiter, loginLimiter, authRoutes);

// User profile + discovery routes (authenticated; generally rate-limited
// so the directory cannot be scraped in bulk).
const usersLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api/users', usersLimiter, userRoutes);

// Unknown routes -> 404, then the centralized error handler.
app.use('/api', notFound);
app.use(errorHandler);

export default app;
