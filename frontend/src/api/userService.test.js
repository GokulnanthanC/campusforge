import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axiosInstance.js', () => ({
  default: {
    get: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
  },
}));

import axiosInstance from './axiosInstance.js';
import * as userService from './userService.js';

describe('userService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getMyProfile calls GET /users/me and returns the body', async () => {
    const body = { success: true, user: { id: '1', email: 'a@b.c' } };
    axiosInstance.get.mockResolvedValue({ data: body });

    const result = await userService.getMyProfile();
    expect(axiosInstance.get).toHaveBeenCalledWith('/users/me');
    expect(result).toEqual(body);
  });

  it('updateMyProfile PUTs the payload to /users/me', async () => {
    const body = { success: true, user: { id: '1', bio: 'Updated' } };
    axiosInstance.put.mockResolvedValue({ data: body });

    const payload = { bio: 'Updated', skills: ['React'] };
    const result = await userService.updateMyProfile(payload);

    expect(axiosInstance.put).toHaveBeenCalledWith('/users/me', payload);
    expect(result).toEqual(body);
  });

  it('getStudent encodes the id in the URL', async () => {
    const body = { success: true, user: { id: 'x/y' } };
    axiosInstance.get.mockResolvedValue({ data: body });

    await userService.getStudent('x/y');
    expect(axiosInstance.get).toHaveBeenCalledWith('/users/x%2Fy');
  });

  it('listStudents builds a query string from non-empty params', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, users: [], pagination: {} } });

    await userService.listStudents({
      search: ' alice ',
      college: '',
      department: undefined,
      skills: 'react, node',
      year: 2,
      page: 3,
      limit: 12,
    });

    const [url] = axiosInstance.get.mock.calls[0];
    const query = new URLSearchParams(url.split('?')[1] || '');
    expect(query.get('search')).toBe('alice');
    expect(query.get('skills')).toBe('react, node');
    expect(query.get('year')).toBe('2');
    expect(query.get('page')).toBe('3');
    expect(query.get('limit')).toBe('12');
    expect(query.has('college')).toBe(false);
    expect(query.has('department')).toBe(false);
  });

  it('listStudents omits the query string when no params are given', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, users: [] } });

    await userService.listStudents({});
    expect(axiosInstance.get).toHaveBeenCalledWith('/users');
  });
});
