import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import AiIdeaGenerator from './AiIdeaGenerator.jsx';
import CreateProject from '@/pages/projects/CreateProject.jsx';
import ProjectDetails from '@/pages/projects/ProjectDetails.jsx';

vi.mock('@/utils/features', () => ({
  isAiEnabled: vi.fn(() => true),
}));

vi.mock('@/api/aiService', () => ({
  generateProjectIdeas: vi.fn(),
  generateProjectDescription: vi.fn(),
  getSkillRecommendations: vi.fn(),
  getTeammateMatches: vi.fn(),
}));

vi.mock('@/api/projectService', () => ({
  getProject: vi.fn(),
  createProject: vi.fn(),
  deleteProject: vi.fn(),
}));

vi.mock('@/api/joinRequestService', () => ({
  requestToJoinProject: vi.fn(),
}));

import * as aiService from '@/api/aiService';
import * as projectService from '@/api/projectService';
import { isAiEnabled } from '@/utils/features';

const ownerUser = {
  _id: 'u1',
  fullName: 'Ada Lovelace',
  email: 'ada@example.com',
  skills: ['React'],
  interests: ['Education'],
};

const sampleProject = {
  _id: 'p1',
  title: 'Campus Study Matcher',
  description: 'Connects students for collaborative coursework.',
  category: 'Web Development',
  requiredSkills: ['React', 'Node.js'],
  techStack: ['React', 'MongoDB'],
  teamSize: 4,
  teamMembers: [{ _id: 'u1', fullName: 'Ada Lovelace' }],
  owner: { _id: 'u1', fullName: 'Ada Lovelace' },
  status: 'open',
  createdAt: '2026-06-01T00:00:00.000Z',
};

const renderRoutes = (initialPath, user = ownerUser) =>
  render(
    <AuthContext.Provider value={{ user, refreshUser: vi.fn(), login: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/ai/ideas" element={<AiIdeaGenerator />} />
          <Route path="/projects/new" element={<CreateProject />} />
          <Route path="/projects/:id" element={<ProjectDetails />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  isAiEnabled.mockReturnValue(true);
});

describe('AI Features UI', () => {
  it('1. AiIdeaGenerator generates ideas, handles errors, and prefills CreateProject', async () => {
    const user = userEvent.setup();
    aiService.generateProjectIdeas
      .mockRejectedValueOnce({
        response: {
          status: 503,
          data: { success: false, message: 'AI service is not configured.' },
        },
      })
      .mockResolvedValueOnce({
        success: true,
        ideas: [
          {
            title: 'AI Lab Scheduler',
            description: 'Smart lab booking and study buddy matcher for STEM students.',
            category: 'Web Development',
            requiredSkills: ['React', 'Node.js'],
            techStack: ['React', 'Express'],
          },
        ],
      });

    renderRoutes('/ai/ideas');

    await user.click(screen.getByRole('button', { name: /Generate project ideas/i }));
    expect(await screen.findByText('AI service is not configured.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Generate project ideas/i }));
    expect(await screen.findByText('AI Lab Scheduler')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Use this idea/i }));
    expect(await screen.findByDisplayValue('AI Lab Scheduler')).toBeInTheDocument();
  });

  it('2. ProjectForm generates a description with AI', async () => {
    const user = userEvent.setup();
    aiService.generateProjectDescription.mockResolvedValue({
      success: true,
      description: 'A collaborative campus platform built to match study partners.',
      suggestedSkills: ['React', 'UI Design'],
    });

    renderRoutes('/projects/new');

    await user.type(screen.getByLabelText(/Project title/i), 'Campus Study Buddy');
    await user.click(screen.getByRole('button', { name: /Generate description with AI/i }));

    await waitFor(() =>
      expect(aiService.generateProjectDescription).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Campus Study Buddy' })
      )
    );
    expect(
      await screen.findByDisplayValue('A collaborative campus platform built to match study partners.')
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('React, UI Design')).toBeInTheDocument();
  });

  it('3 & 4. ProjectDetails runs AI Skill Gap Analysis and AI Teammate Matching', async () => {
    const user = userEvent.setup();
    projectService.getProject.mockResolvedValue({
      success: true,
      project: sampleProject,
      myJoinRequest: null,
      pendingRequestCount: 0,
    });
    aiService.getSkillRecommendations.mockResolvedValue({
      success: true,
      matchScore: 50,
      matchedSkills: ['React'],
      missingSkills: ['Node.js'],
      summary: 'You cover React; learn Node.js next.',
      recommendations: [
        { skill: 'Node.js', priority: 'high', reason: 'Needed for backend APIs.' },
      ],
      learningPath: ['Build an Express API'],
    });
    aiService.getTeammateMatches.mockResolvedValue({
      success: true,
      summary: 'Bob is the top match.',
      matches: [
        {
          student: { _id: 'u2', fullName: 'Bob Builder', collegeName: 'Tech U', department: 'CS' },
          matchScore: 100,
          matchedSkills: ['React', 'Node.js'],
          missingSkills: [],
          fitReason: 'Covers all required skills.',
          suggestedRole: 'Full-Stack Lead',
        },
      ],
    });

    renderRoutes('/projects/p1', ownerUser);

    await user.click(await screen.findByRole('button', { name: /Analyze My Skill Match/i }));
    expect(await screen.findByText('50% skill match')).toBeInTheDocument();
    expect(screen.getByText('You cover React; learn Node.js next.')).toBeInTheDocument();
    expect(screen.getByText('Needed for backend APIs.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Find Matching Teammates/i }));
    expect(await screen.findByText('Bob Builder')).toBeInTheDocument();
    expect(screen.getByText('100% match')).toBeInTheDocument();
    expect(screen.getByText('Full-Stack Lead')).toBeInTheDocument();
  });

  it('shows paused notice and hides AI panels when AI features are paused', async () => {
    isAiEnabled.mockReturnValue(false);
    projectService.getProject.mockResolvedValue({
      success: true,
      project: sampleProject,
      myJoinRequest: null,
      pendingRequestCount: 0,
    });

    renderRoutes('/ai/ideas', ownerUser);
    expect(await screen.findByText(/AI features are currently paused/i)).toBeInTheDocument();

    renderRoutes('/projects/p1', ownerUser);
    await screen.findByRole('heading', { name: 'Campus Study Matcher' });
    expect(screen.queryByRole('button', { name: /Analyze My Skill Match/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Find Matching Teammates/i })).not.toBeInTheDocument();
  });
});
