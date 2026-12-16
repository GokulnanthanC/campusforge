import express from 'express';
import {
  createNotification,
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from '../controllers/notificationController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Declare /read-all before /:id so it is never parsed as a notification id.
router.put('/read-all', protect, markAllNotificationsAsRead);
router.post('/', protect, createNotification);
router.get('/', protect, getMyNotifications);
router.put('/:id/read', protect, markNotificationAsRead);
router.delete('/:id', protect, deleteNotification);

export default router;
