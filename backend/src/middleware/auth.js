import jwt from 'jsonwebtoken';
import User from '../models/User.js';

/**
 * Protect a route: require a valid Bearer token, then load the user from
 * MongoDB. Loading per-request means a deleted user's token stops working
 * immediately (instead of living until expiry) and req.user is always fresh.
 * The password hash is never selected here.
 */
const protect = async (req, res, next) => {
  const authHeader = req.header('Authorization');

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists.' });
    }

    req.user = user;
    next();
  } catch (error) {
    // Covers JsonWebTokenError (malformed/bad signature) and TokenExpiredError.
    // The specific reason is deliberately not exposed to the client.
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

export { protect };
