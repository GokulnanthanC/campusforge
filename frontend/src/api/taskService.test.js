import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axiosInstance.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import axiosInstance from './axiosInstance.js';
import * as taskService from './taskService.js';

describe('taskService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('listProjectTasks builds query string for filters', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, tasks: [] } });

    await taskService.listProjectTasks('p1', {
      status: 'todo',
      assignedTo: 'me',
      priority: '',
    });

    expect(axiosInstance.get).toHaveBeenCalledWith(
      '/projects/p1/tasks?status=todo&assignedTo=me'
    );
  });

  it('createTask POSTs to /projects/:projectId/tasks', async () => {
    axiosInstance.post.mockResolvedValue({ data: { success: true, task: { _id: 't1' } } });
    const payload = { title: 'Write tests', priority: 'high' };

    await taskService.createTask('p1', payload);
    expect(axiosInstance.post).toHaveBeenCalledWith('/projects/p1/tasks', payload);
  });

  it('updateTask, updateTaskStatus, assignTask, and deleteTask call correct endpoints', async () => {
    axiosInstance.put.mockResolvedValue({ data: { success: true } });
    axiosInstance.patch.mockResolvedValue({ data: { success: true } });
    axiosInstance.delete.mockResolvedValue({ data: { success: true } });

    await taskService.updateTask('t1', { title: 'Updated' });
    expect(axiosInstance.put).toHaveBeenCalledWith('/tasks/t1', { title: 'Updated' });

    await taskService.updateTaskStatus('t1', 'completed');
    expect(axiosInstance.patch).toHaveBeenCalledWith('/tasks/t1/status', { status: 'completed' });

    await taskService.assignTask('t1', 'u2');
    expect(axiosInstance.patch).toHaveBeenCalledWith('/tasks/t1/assign', { assignedTo: 'u2' });

    await taskService.deleteTask('t1');
    expect(axiosInstance.delete).toHaveBeenCalledWith('/tasks/t1');
  });
});
