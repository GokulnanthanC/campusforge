import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axiosInstance.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import axiosInstance from './axiosInstance.js';
import * as aiService from './aiService.js';

describe('aiService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls all /ai/* endpoints with expected payloads', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, configured: true } });
    axiosInstance.post.mockResolvedValue({ data: { success: true } });

    await aiService.getAiStatus();
    expect(axiosInstance.get).toHaveBeenCalledWith('/ai/status');

    await aiService.generateProjectIdeas({ interests: ['AI'], technologies: ['React'], count: 3 });
    expect(axiosInstance.post).toHaveBeenCalledWith('/ai/project-ideas', {
      interests: ['AI'],
      technologies: ['React'],
      count: 3,
    });

    await aiService.generateProjectDescription({ title: 'Study App' });
    expect(axiosInstance.post).toHaveBeenCalledWith('/ai/project-description', {
      title: 'Study App',
    });

    await aiService.getSkillRecommendations({ projectId: 'p1' });
    expect(axiosInstance.post).toHaveBeenCalledWith('/ai/skill-recommendations', {
      projectId: 'p1',
    });

    await aiService.getTeammateMatches({ projectId: 'p1', limit: 5 });
    expect(axiosInstance.post).toHaveBeenCalledWith('/ai/teammate-matches', {
      projectId: 'p1',
      limit: 5,
    });
  });
});
