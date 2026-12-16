import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import ProjectTasks from './ProjectTasks.jsx';

vi.mock('@/api/taskService', () => ({
  listProjectTasks: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  updateTaskStatus: vi.fn(),
  assignTask: vi.fn(),
  deleteTask: vi.fn(),
}));

import * as taskService from '@/api/taskService';

const ownerUser = { _id: 'u1', fullName: 'Ada Lovelace', email: 'ada@example.com' };
const memberUser = { _id: 'u2', fullName: 'Bob Builder', email: 'bob@example.com' };

const projectData = {
  _id: 'p1',
  title: 'Campus Study Matcher',
  owner: { _id: 'u1', fullName: 'Ada Lovelace' },
  teamMembers: [
    { _id: 'u1', fullName: 'Ada Lovelace' },
    { _id: 'u2', fullName: 'Bob Builder' },
    { _id: 'u3', fullName: 'Carol Coder' },
  ],
};

const tasksList = [
  {
    _id: 't1',
    title: 'Build API routes',
    description: 'Implement CRUD endpoints for tasks.',
    priority: 'high',
    status: 'todo',
    dueDate: '2027-04-20T00:00:00.000Z',
    createdAt: '2026-07-01T00:00:00.000Z',
    assignedTo: { _id: 'u2', fullName: 'Bob Builder', profilePicture: '' },
    createdBy: { _id: 'u1', fullName: 'Ada Lovelace' },
  },
  {
    _id: 't2',
    title: 'Design UI cards',
    description: 'Create responsive task cards.',
    priority: 'low',
    status: 'in_progress',
    dueDate: null,
    createdAt: '2026-07-02T00:00:00.000Z',
    assignedTo: { _id: 'u3', fullName: 'Carol Coder', profilePicture: '' },
    createdBy: { _id: 'u1', fullName: 'Ada Lovelace' },
  },
];

const listResponse = (tasks = tasksList) => ({
  success: true,
  project: projectData,
  tasks,
  summary: { total: tasks.length, todo: 1, in_progress: 1, completed: 0 },
  pagination: { page: 1, limit: 12, total: tasks.length, totalPages: 1, hasNextPage: false, hasPrevPage: false },
});

const renderTasks = (user = ownerUser) =>
  render(
    <AuthContext.Provider value={{ user, refreshUser: vi.fn(), login: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter
        initialEntries={['/projects/p1/tasks']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/projects/:id/tasks" element={<ProjectTasks />} />
          <Route path="/projects/:id" element={<div>Project Details Page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ProjectTasks page', () => {
  it('allows project owner to create, filter, update status, and delete tasks', async () => {
    const user = userEvent.setup();
    taskService.listProjectTasks.mockResolvedValue(listResponse());
    taskService.createTask.mockResolvedValue({ success: true, task: { _id: 't3', title: 'Write docs' } });
    taskService.updateTaskStatus.mockResolvedValue({ success: true });
    taskService.deleteTask.mockResolvedValue({ success: true });

    renderTasks(ownerUser);

    expect(await screen.findByText('Build API routes')).toBeInTheDocument();
    expect(screen.getByText('High priority')).toBeInTheDocument();
    expect(screen.getByText(/Apr 20, 2027/)).toBeInTheDocument();

    // Create task with assignment & priority
    const createSection = screen.getByText('Create a new task').closest('section');
    await user.type(within(createSection).getByLabelText(/Task title/i), 'Write docs');
    await user.selectOptions(within(createSection).getByLabelText(/Assign to team member/i), 'u2');
    await user.selectOptions(within(createSection).getByLabelText(/^Priority$/i), 'urgent');
    await user.click(within(createSection).getByRole('button', { name: /Add task/i }));

    await waitFor(() =>
      expect(taskService.createTask).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({
          title: 'Write docs',
          assignedTo: 'u2',
          priority: 'urgent',
          status: 'todo',
        })
      )
    );
    expect(await screen.findByText('Task created successfully.')).toBeInTheDocument();

    // Filter by status & assignee
    await user.selectOptions(screen.getByLabelText(/^Status$/i), 'todo');
    await user.selectOptions(screen.getByLabelText(/^Assignee$/i), 'u2');
    await waitFor(() =>
      expect(taskService.listProjectTasks).toHaveBeenLastCalledWith(
        'p1',
        expect.objectContaining({ status: 'todo', assignedTo: 'u2' })
      )
    );

    // Update status
    await user.selectOptions(
      screen.getByLabelText('Status for Build API routes'),
      'completed'
    );
    await waitFor(() =>
      expect(taskService.updateTaskStatus).toHaveBeenCalledWith('t1', 'completed')
    );

    // Delete task
    const deleteButtons = screen.getAllByRole('button', { name: /^Delete$/i });
    await user.click(deleteButtons[0]);
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(taskService.deleteTask).toHaveBeenCalledWith('t1'));
  });

  it('allows team members to update status of their assigned task while hiding owner-only controls', async () => {
    const user = userEvent.setup();
    taskService.listProjectTasks.mockResolvedValue(listResponse());
    taskService.updateTaskStatus.mockResolvedValue({ success: true });

    renderTasks(memberUser);

    expect(await screen.findByText('Build API routes')).toBeInTheDocument();
    // Team member does not see task creation form or Edit/Delete buttons
    expect(screen.queryByRole('button', { name: /Add task/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete$/i })).not.toBeInTheDocument();

    // Own assigned task status control is enabled; teammate's task status control is disabled
    const myStatusSelect = screen.getByLabelText('Status for Build API routes');
    const otherStatusSelect = screen.getByLabelText('Status for Design UI cards');
    expect(myStatusSelect).not.toBeDisabled();
    expect(otherStatusSelect).toBeDisabled();

    await user.selectOptions(myStatusSelect, 'in_progress');
    await waitFor(() =>
      expect(taskService.updateTaskStatus).toHaveBeenCalledWith('t1', 'in_progress')
    );
  });

  it('shows authorization error when an outsider cannot access project tasks', async () => {
    taskService.listProjectTasks.mockRejectedValue({
      response: {
        status: 403,
        data: { success: false, message: 'Only project members can view project tasks' },
      },
    });

    renderTasks({ _id: 'outsider', fullName: 'Eve' });

    expect(
      await screen.findByText('Only project members can view project tasks')
    ).toBeInTheDocument();
  });
});
