import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axiosInstance.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import axiosInstance from './axiosInstance.js';
import * as projectService from './projectService.js';

describe('projectService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('createProject POSTs payload to /projects', async () => {
    const body = { success: true, project: { _id: 'p1', title: 'Test' } };
    axiosInstance.post.mockResolvedValue({ data: body });

    const payload = { title: 'Test', description: 'Long enough description', category: 'Web Development' };
    const result = await projectService.createProject(payload);

    expect(axiosInstance.post).toHaveBeenCalledWith('/projects', payload);
    expect(result).toEqual(body);
  });

  it('listProjects builds query string from non-empty params', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, projects: [], pagination: {} } });

    await projectService.listProjects({
      search: ' study ',
      category: 'Web Development',
      technology: '',
      status: undefined,
      sort: 'deadline',
      page: 2,
      limit: 12,
    });

    const [url] = axiosInstance.get.mock.calls[0];
    const query = new URLSearchParams(url.split('?')[1] || '');
    expect(query.get('search')).toBe('study');
    expect(query.get('category')).toBe('Web Development');
    expect(query.get('sort')).toBe('deadline');
    expect(query.get('page')).toBe('2');
    expect(query.get('limit')).toBe('12');
    expect(query.has('technology')).toBe(false);
    expect(query.has('status')).toBe(false);
  });

  it('listProjects omits query string when empty', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, projects: [] } });

    await projectService.listProjects({});
    expect(axiosInstance.get).toHaveBeenCalledWith('/projects');
  });

  it('getProject encodes id in URL', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, project: {} } });

    await projectService.getProject('a/b');
    expect(axiosInstance.get).toHaveBeenCalledWith('/projects/a%2Fb');
  });

  it('updateProject PUTs payload to /projects/:id', async () => {
    const body = { success: true, project: { _id: 'p1', title: 'Updated' } };
    axiosInstance.put.mockResolvedValue({ data: body });

    const result = await projectService.updateProject('p1', { title: 'Updated' });
    expect(axiosInstance.put).toHaveBeenCalledWith('/projects/p1', { title: 'Updated' });
    expect(result).toEqual(body);
  });

  it('deleteProject sends DELETE /projects/:id', async () => {
    const body = { success: true, message: 'Project deleted successfully' };
    axiosInstance.delete.mockResolvedValue({ data: body });

    const result = await projectService.deleteProject('p1');
    expect(axiosInstance.delete).toHaveBeenCalledWith('/projects/p1');
    expect(result).toEqual(body);
  });
});
