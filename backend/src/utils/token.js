import jwt from 'jsonwebtoken';

// The value shipped in .env.example. Startup refuses to run with it.
const PLACEHOLDER_JWT_SECRET = 'change-me-to-a-long-random-secret';
const MIN_JWT_SECRET_LENGTH = 32;

/**
 * Fail fast on a missing, too-short, or still-placeholder JWT secret.
 * Deploying by copying .env.example verbatim must never silently work,
 * because anyone who has seen the repo could forge tokens.
 */
export const validateJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error('JWT_SECRET is not set. Set a long random secret in your .env (see .env.example).');
  }
  if (secret === PLACEHOLDER_JWT_SECRET) {
    throw new Error(
      'JWT_SECRET is still the placeholder from .env.example. Generate a long random secret, e.g. `node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"`.'
    );
  }
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET is too short (${secret.length} characters). Use at least ${MIN_JWT_SECRET_LENGTH} random characters.`
    );
  }
};

/**
 * Sign an access token for a user. Payload is intentionally minimal
 * ({ id } plus standard iat/exp): no email, role, or other profile data.
 */
export const generateToken = (userId) => {
  validateJwtSecret();
  return jwt.sign({ id: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};
