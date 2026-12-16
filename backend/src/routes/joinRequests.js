import express from 'express';
import {
  getMyJoinRequests,
  acceptJoinRequest,
  rejectJoinRequest,
} from '../controllers/joinRequestController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.get('/my', protect, getMyJoinRequests);
router.put('/:id/accept', protect, acceptJoinRequest);
router.put('/:id/reject', protect, rejectJoinRequest);

export default router;
