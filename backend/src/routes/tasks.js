import express from 'express';
import {
  getTaskById,
  updateTask,
  updateTaskStatus,
  assignTask,
  deleteTask,
} from '../controllers/taskController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.get('/:id', protect, getTaskById);
router.put('/:id', protect, updateTask);
router.patch('/:id/status', protect, updateTaskStatus);
router.patch('/:id/assign', protect, assignTask);
router.delete('/:id', protect, deleteTask);

export default router;
