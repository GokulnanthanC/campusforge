import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import ExploreProjects from './ExploreProjects.jsx';
import CreateProject from './CreateProject.jsx';
import ProjectDetails from './ProjectDetails.jsx';
import MyProjects from './MyProjects.jsx';
import EditProject from './EditProject.jsx';

vi.mock('@/api/projectService', () => ({
  listProjects: vi.fn(),
  createProject: vi.fn(),
  getProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));

import * as projectService from '@/api/projectService';

const ownerUser = {
  _id: 'u1',
  fullName: 'Ada Lovelace',
  email: 'ada@example.com',
};

const otherUser = {
  _id: 'u2',
  fullName: 'Bob Builder',
  email: 'bob@example.com',
};

const sampleProject = {
  _id: 'p1',
  title: 'Campus Study Matcher',
  description: 'Connects students for collaborative coursework and hackathon teams.',
  category: 'Web Development',
  requiredSkills: ['React', 'UI Design'],
  techStack: ['React', 'Node.js'],
  teamSize: 4,
  teamMembers: [
    { _id: 'u1', fullName: 'Ada Lovelace', collegeName: 'Tech U', department: 'CS', yearOfStudy: 3 },
  ],
  owner: { _id: 'u1', fullName: 'Ada Lovelace', collegeName: 'Tech U', department: 'CS', yearOfStudy: 3 },
  status: 'open',
  createdAt: '2026-06-01T00:00:00.000Z',
  deadline: '2027-05-01T00:00:00.000Z',
};

const paged = (projects, page = 1, totalPages = 1, total = projects.length) => ({
  success: true,
  projects,
  pagination: {
    page,
    limit: 12,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  },
});

const renderRoutes = (initialPath, user = ownerUser) =>
  render(
    <AuthContext.Provider value={{ user, refreshUser: vi.fn(), login: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/projects" element={<ExploreProjects />} />
          <Route path="/projects/new" element={<CreateProject />} />
          <Route path="/projects/mine" element={<MyProjects />} />
          <Route path="/projects/:id" element={<ProjectDetails />} />
          <Route path="/projects/:id/edit" element={<EditProject />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ExploreProjects', () => {
  it('loads projects and supports search, category/tech filters, sort, and pagination', async () => {
    const user = userEvent.setup();
    projectService.listProjects
      .mockResolvedValueOnce(paged([sampleProject], 1, 2, 13))
      .mockResolvedValue(paged([{ ...sampleProject, _id: 'p2', title: 'Robotics Lab Hub' }], 1, 1, 1));

    renderRoutes('/projects');

    expect(await screen.findByText('Campus Study Matcher')).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Category/i), 'AI / ML');
    await user.selectOptions(screen.getByLabelText(/Sort by/i), 'title_asc');
    await user.type(screen.getByLabelText(/Technology/i), 'Python');

    await waitFor(() =>
      expect(projectService.listProjects).toHaveBeenLastCalledWith(
        expect.objectContaining({
          category: 'AI / ML',
          sort: 'title_asc',
          technology: 'Python',
          page: 1,
        })
      )
    );

    await user.type(screen.getByLabelText(/Search by title/i), 'robotics');
    await waitFor(
      () =>
        expect(projectService.listProjects).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: 'robotics', page: 1 })
        ),
      { timeout: 3000 }
    );
  });

  it('shows empty state and error recovery', async () => {
    const user = userEvent.setup();
    projectService.listProjects
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce(paged([], 1, 1, 0));

    renderRoutes('/projects');

    expect(await screen.findByText(/Unable to reach the server/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('No projects found')).toBeInTheDocument();
  });
});

describe('CreateProject', () => {
  it('validates client fields and creates a project, then navigates to details', async () => {
    const user = userEvent.setup();
    projectService.createProject.mockResolvedValue({ success: true, project: sampleProject });
    projectService.getProject.mockResolvedValue({ success: true, project: sampleProject });

    renderRoutes('/projects/new');

    await user.click(screen.getByRole('button', { name: /Create project/i }));
    expect(await screen.findByText('Project title is required')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Project title/i), 'Campus Study Matcher');
    await user.type(
      screen.getByLabelText(/Description/i),
      'Connects students for collaborative coursework and hackathon teams.'
    );
    await user.selectOptions(screen.getByLabelText(/Category/i), 'Web Development');
    await user.type(screen.getByLabelText(/Required skills/i), 'React, UI Design');
    await user.type(screen.getByLabelText(/Technology stack/i), 'React, Node.js');

    await user.click(screen.getByRole('button', { name: /Create project/i }));

    await waitFor(() =>
      expect(projectService.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Campus Study Matcher',
          category: 'Web Development',
          requiredSkills: ['React', 'UI Design'],
          techStack: ['React', 'Node.js'],
          teamSize: 4,
          status: 'open',
        })
      )
    );

    expect(await screen.findByText('Your project has been created.')).toBeInTheDocument();
  });
});

describe('ProjectDetails & Security', () => {
  it('shows Edit and Delete for the project owner and deletes with confirmation', async () => {
    const user = userEvent.setup();
    projectService.getProject.mockResolvedValue({ success: true, project: sampleProject });
    projectService.deleteProject.mockResolvedValue({ success: true });
    projectService.listProjects.mockResolvedValue(paged([], 1, 1, 0));

    renderRoutes('/projects/p1', ownerUser);

    expect(await screen.findByRole('heading', { name: 'Campus Study Matcher' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit project/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Delete project/i }));
    expect(screen.getByText(/Delete this project\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirm delete/i }));

    await waitFor(() => expect(projectService.deleteProject).toHaveBeenCalledWith('p1'));
    expect(await screen.findByText(/Deleted "Campus Study Matcher"\./i)).toBeInTheDocument();
  });

  it('hides Edit and Delete controls for non-owners', async () => {
    projectService.getProject.mockResolvedValue({ success: true, project: sampleProject });

    renderRoutes('/projects/p1', otherUser);

    expect(await screen.findByRole('heading', { name: 'Campus Study Matcher' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Edit project/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete project/i })).not.toBeInTheDocument();
  });
});

describe('MyProjects & EditProject', () => {
  it('lists owned projects on MyProjects and deletes inline', async () => {
    const user = userEvent.setup();
    projectService.listProjects
      .mockResolvedValueOnce(paged([sampleProject]))
      .mockResolvedValueOnce(paged([]));
    projectService.deleteProject.mockResolvedValue({ success: true });

    renderRoutes('/projects/mine', ownerUser);

    expect(await screen.findByText('Campus Study Matcher')).toBeInTheDocument();
    expect(projectService.listProjects).toHaveBeenCalledWith(
      expect.objectContaining({ owner: 'me' })
    );

    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));

    await waitFor(() => expect(projectService.deleteProject).toHaveBeenCalledWith('p1'));
    expect(await screen.findByText(/Deleted "Campus Study Matcher"\./i)).toBeInTheDocument();
  });

  it('prefills EditProject for owner and saves changes', async () => {
    const user = userEvent.setup();
    projectService.getProject
      .mockResolvedValueOnce({ success: true, project: sampleProject })
      .mockResolvedValueOnce({
        success: true,
        project: { ...sampleProject, title: 'Updated Matcher' },
      });
    projectService.updateProject.mockResolvedValue({
      success: true,
      project: { ...sampleProject, title: 'Updated Matcher' },
    });

    renderRoutes('/projects/p1/edit', ownerUser);

    const titleInput = await screen.findByDisplayValue('Campus Study Matcher');
    await user.clear(titleInput);
    await user.type(titleInput, 'Updated Matcher');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    await waitFor(() =>
      expect(projectService.updateProject).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ title: 'Updated Matcher' })
      )
    );
    expect(await screen.findByText('Your project changes have been saved.')).toBeInTheDocument();
  });

  it('blocks non-owners on EditProject with an access error', async () => {
    projectService.getProject.mockResolvedValue({ success: true, project: sampleProject });

    renderRoutes('/projects/p1/edit', otherUser);

    expect(
      await screen.findByText('Only the project owner can edit this project.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save changes/i })).not.toBeInTheDocument();
  });
});
