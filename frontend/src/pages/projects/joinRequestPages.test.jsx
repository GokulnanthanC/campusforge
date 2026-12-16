import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import ProjectDetails from './ProjectDetails.jsx';
import MyJoinRequests from './MyJoinRequests.jsx';
import IncomingRequests from './IncomingRequests.jsx';

vi.mock('@/api/projectService', () => ({
  getProject: vi.fn(),
  listProjects: vi.fn(),
  deleteProject: vi.fn(),
}));

vi.mock('@/api/joinRequestService', () => ({
  requestToJoinProject: vi.fn(),
  getMyJoinRequests: vi.fn(),
  getProjectRequests: vi.fn(),
  acceptJoinRequest: vi.fn(),
  rejectJoinRequest: vi.fn(),
}));

import * as projectService from '@/api/projectService';
import * as joinRequestService from '@/api/joinRequestService';

const ownerUser = { _id: 'u1', fullName: 'Ada Lovelace', email: 'ada@example.com' };
const studentUser = { _id: 'u2', fullName: 'Bob Builder', email: 'bob@example.com' };

const baseProject = {
  _id: 'p1',
  title: 'Campus Study Matcher',
  description: 'Connects students for collaborative coursework and hackathon teams.',
  category: 'Web Development',
  requiredSkills: ['React'],
  techStack: ['React', 'Node.js'],
  teamSize: 2,
  teamMembers: [
    { _id: 'u1', fullName: 'Ada Lovelace', collegeName: 'Tech U', department: 'CS', yearOfStudy: 3 },
  ],
  owner: { _id: 'u1', fullName: 'Ada Lovelace', collegeName: 'Tech U', department: 'CS', yearOfStudy: 3 },
  status: 'open',
  createdAt: '2026-06-01T00:00:00.000Z',
};

const renderRoutes = (initialPath, user = studentUser) =>
  render(
    <AuthContext.Provider value={{ user, refreshUser: vi.fn(), login: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/projects/:id" element={<ProjectDetails />} />
          <Route path="/projects/:id/requests" element={<IncomingRequests />} />
          <Route path="/join-requests/my" element={<MyJoinRequests />} />
          <Route path="/join-requests/incoming" element={<IncomingRequests />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ProjectDetails Join Project workflow', () => {
  it('lets a non-owner student submit a join request with a message', async () => {
    const user = userEvent.setup();
    projectService.getProject.mockResolvedValue({
      success: true,
      project: baseProject,
      myJoinRequest: null,
      pendingRequestCount: 0,
    });
    joinRequestService.requestToJoinProject.mockResolvedValue({
      success: true,
      joinRequest: {
        _id: 'jr1',
        status: 'pending',
        message: 'I can help with React UI.',
      },
    });

    renderRoutes('/projects/p1', studentUser);

    const joinBtn = await screen.findByRole('button', { name: /Join Project/i });
    await user.click(joinBtn);

    await user.type(screen.getByLabelText(/Joining message/i), 'I can help with React UI.');
    await user.click(screen.getByRole('button', { name: /Send join request/i }));

    await waitFor(() =>
      expect(joinRequestService.requestToJoinProject).toHaveBeenCalledWith(
        'p1',
        'I can help with React UI.'
      )
    );

    expect(await screen.findByText(/Your join request has been sent/i)).toBeInTheDocument();
    expect(screen.getByText(/Request Pending/i)).toBeInTheDocument();
    expect(screen.getByText(/Team Members \(1 \/ 2\)/i)).toBeInTheDocument();
  });

  it('shows Incoming requests link with pending badge for project owner', async () => {
    projectService.getProject.mockResolvedValue({
      success: true,
      project: baseProject,
      myJoinRequest: null,
      pendingRequestCount: 3,
    });

    renderRoutes('/projects/p1', ownerUser);

    const reqLink = await screen.findByRole('link', { name: /Incoming requests/i });
    expect(reqLink).toHaveAttribute('href', '/projects/p1/requests');
    expect(screen.getByText('3')).toBeInTheDocument();
  });
});

describe('MyJoinRequests page', () => {
  it('lists student join requests and filters by status', async () => {
    const user = userEvent.setup();
    joinRequestService.getMyJoinRequests
      .mockResolvedValueOnce({
        success: true,
        joinRequests: [
          {
            _id: 'jr1',
            status: 'pending',
            message: 'Interested in frontend!',
            requestedAt: '2026-07-01T00:00:00.000Z',
            project: {
              _id: 'p1',
              title: 'Campus Study Matcher',
              category: 'Web Development',
              teamSize: 4,
              teamMembers: [{ _id: 'u1' }],
              owner: { _id: 'u1', fullName: 'Ada Lovelace' },
            },
          },
        ],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
      })
      .mockResolvedValueOnce({
        success: true,
        joinRequests: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 1, hasNextPage: false, hasPrevPage: false },
      });

    renderRoutes('/join-requests/my', studentUser);

    expect(await screen.findByText('Campus Study Matcher')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: /My join requests/i });
    expect(within(list).getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText(/Interested in frontend!/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Filter by status/i), 'accepted');
    await waitFor(() =>
      expect(joinRequestService.getMyJoinRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'accepted', page: 1 })
      )
    );
    expect(await screen.findByText('No matching join requests')).toBeInTheDocument();
  });
});

describe('IncomingRequests page', () => {
  const pendingReq1 = {
    _id: 'jr1',
    status: 'pending',
    message: 'I love building APIs.',
    requestedAt: '2026-07-01T00:00:00.000Z',
    student: {
      _id: 'u2',
      fullName: 'Bob Builder',
      collegeName: 'Tech U',
      department: 'CS',
      yearOfStudy: 2,
      skills: ['Node.js', 'MongoDB'],
    },
  };

  const pendingReq2 = {
    _id: 'jr2',
    status: 'pending',
    message: 'I can help with UI tests.',
    requestedAt: '2026-07-02T00:00:00.000Z',
    student: {
      _id: 'u3',
      fullName: 'Carol Tester',
      collegeName: 'Tech U',
      department: 'SE',
      yearOfStudy: 4,
      skills: ['Vitest'],
    },
  };

  it('accepts a request, adds the student to Team Members, and disables further accepts when team is full', async () => {
    const user = userEvent.setup();
    joinRequestService.getProjectRequests.mockResolvedValue({
      success: true,
      project: baseProject,
      joinRequests: [pendingReq1, pendingReq2],
      pagination: { page: 1, limit: 12, total: 2, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    });

    const updatedProject = {
      ...baseProject,
      teamMembers: [
        ...baseProject.teamMembers,
        { _id: 'u2', fullName: 'Bob Builder', department: 'CS' },
      ],
    };
    joinRequestService.acceptJoinRequest.mockResolvedValue({
      success: true,
      joinRequest: { ...pendingReq1, status: 'accepted' },
      project: updatedProject,
    });

    renderRoutes('/projects/p1/requests', ownerUser);

    expect(await screen.findByText('Bob Builder')).toBeInTheDocument();
    expect(screen.getByText('Carol Tester')).toBeInTheDocument();

    const acceptButtons = screen.getAllByRole('button', { name: /^Accept$/i });
    await user.click(acceptButtons[0]);

    await waitFor(() => expect(joinRequestService.acceptJoinRequest).toHaveBeenCalledWith('jr1'));
    expect(await screen.findByText(/Accepted Bob Builder onto the team/i)).toBeInTheDocument();
    expect(screen.getByText(/Team Members \(2 \/ 2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Team is full\./i)).toBeInTheDocument();

    // Remaining pending Accept button must now be disabled because 2/2 is full
    const remainingAccept = screen.getByRole('button', { name: /^Accept$/i });
    expect(remainingAccept).toBeDisabled();
  });

  it('rejects a pending request and updates its status badge', async () => {
    const user = userEvent.setup();
    joinRequestService.getProjectRequests.mockResolvedValue({
      success: true,
      project: baseProject,
      joinRequests: [pendingReq2],
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    });
    joinRequestService.rejectJoinRequest.mockResolvedValue({
      success: true,
      joinRequest: { ...pendingReq2, status: 'rejected' },
    });

    renderRoutes('/projects/p1/requests', ownerUser);

    await user.click(await screen.findByRole('button', { name: /^Reject$/i }));

    await waitFor(() => expect(joinRequestService.rejectJoinRequest).toHaveBeenCalledWith('jr2'));
    const list = screen.getByRole('list', { name: /Incoming join requests/i });
    expect(await within(list).findByText('Rejected')).toBeInTheDocument();
  });

  it('loads owner projects in overview mode (/join-requests/incoming)', async () => {
    projectService.listProjects.mockResolvedValue({
      success: true,
      projects: [baseProject],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
    joinRequestService.getProjectRequests.mockResolvedValue({
      success: true,
      project: baseProject,
      joinRequests: [pendingReq1],
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    });

    renderRoutes('/join-requests/incoming', ownerUser);

    expect(await screen.findByLabelText(/Project/i)).toBeInTheDocument();
    expect(await screen.findByText('Bob Builder')).toBeInTheDocument();
  });
});
