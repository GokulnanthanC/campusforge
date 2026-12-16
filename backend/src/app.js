import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import projectRoutes from './routes/projects.js';
import joinRequestRoutes from './routes/joinRequests.js';
import taskRoutes from './routes/tasks.js';
import notificationRoutes from './routes/notifications.js';
import aiRoutes from './routes/ai.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const app = express();

// Trust the first reverse proxy (Render, Railway, etc.) in production so
// express-rate-limit and req.ip read the real client IP from X-Forwarded-For.
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// CORS: only the configured frontend origin(s) may call the API from a
// browser. CLIENT_URL can hold a comma-separated allowlist.
const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, '');
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // No Origin header (curl, server-to-server, tests) is allowed through.
      if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
        return callback(null, true);
      }
      const err = new Error(`Origin ${origin} is not allowed by CORS`);
      err.statusCode = 403;
      return callback(err);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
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

// Project management routes (authenticated + rate-limited).
const projectsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api/projects', projectsLimiter, projectRoutes);
app.use('/api/join-requests', projectsLimiter, joinRequestRoutes);
app.use('/api/tasks', projectsLimiter, taskRoutes);
app.use('/api/notifications', projectsLimiter, notificationRoutes);

// AI endpoints (strictly rate-limited per IP to control LLM cost/abuse).
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { success: false, message: 'Too many AI requests. Please wait a few minutes and try again.' },
});
app.use('/api/ai', aiLimiter, aiRoutes);

// Unknown routes -> 404, then the centralized error handler.
app.use('/api', notFound);
app.use(errorHandler);

export default app;
