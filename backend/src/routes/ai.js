import express from 'express';
import {
  getAiServiceStatus,
  postProjectIdeas,
  postProjectDescription,
  postSkillRecommendations,
  postTeammateMatches,
} from '../controllers/aiController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.get('/status', protect, getAiServiceStatus);
router.post('/project-ideas', protect, postProjectIdeas);
router.post('/project-description', protect, postProjectDescription);
router.post('/skill-recommendations', protect, postSkillRecommendations);
router.post('/teammate-matches', protect, postTeammateMatches);

export default router;
