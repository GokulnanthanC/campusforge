import express from 'express';
import {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
} from '../controllers/projectController.js';
import {
  createJoinRequest,
  getProjectRequests,
} from '../controllers/joinRequestController.js';
import {
  createTask,
  listProjectTasks,
} from '../controllers/taskController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.post('/', protect, createProject);
router.get('/', protect, listProjects);
router.post('/:id/join', protect, createJoinRequest);
router.get('/:id/requests', protect, getProjectRequests);
router.post('/:projectId/tasks', protect, createTask);
router.get('/:projectId/tasks', protect, listProjectTasks);
router.get('/:id', protect, getProjectById);
router.put('/:id', protect, updateProject);
router.delete('/:id', protect, deleteProject);

export default router;
