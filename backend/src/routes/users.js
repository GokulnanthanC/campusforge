import express from 'express';
import {
  updateMyProfile,
  getMyProfile,
  getUserById,
  listUsers,
} from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Every route requires a signed-in user. 'me' is declared before ':id' so
// it is never interpreted as a user id.
router.put('/me', protect, updateMyProfile);
router.get('/me', protect, getMyProfile);
router.get('/:id', protect, getUserById);
router.get('/', protect, listUsers);

export default router;
