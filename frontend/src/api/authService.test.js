import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axiosInstance.js', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

import axiosInstance from './axiosInstance.js';
import * as authService from './authService.js';

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('register posts the payload and returns the response body', async () => {
    const body = { success: true, token: 'tok', user: { id: '1' } };
    axiosInstance.post.mockResolvedValue({ data: body });

    const payload = { fullName: 'Ada', email: 'ada@example.com', password: 'password123' };
    const result = await authService.register(payload);

    expect(axiosInstance.post).toHaveBeenCalledWith('/auth/register', payload);
    expect(result).toEqual(body);
  });

  it('login posts credentials and returns the response body', async () => {
    const body = { success: true, token: 'tok', user: { id: '1' } };
    axiosInstance.post.mockResolvedValue({ data: body });

    const payload = { email: 'ada@example.com', password: 'password123' };
    const result = await authService.login(payload);

    expect(axiosInstance.post).toHaveBeenCalledWith('/auth/login', payload);
    expect(result).toEqual(body);
  });

  it('getMe fetches the current user', async () => {
    const body = { success: true, user: { id: '1', email: 'ada@example.com' } };
    axiosInstance.get.mockResolvedValue({ data: body });

    const result = await authService.getMe();

    expect(axiosInstance.get).toHaveBeenCalledWith('/auth/me');
    expect(result).toEqual(body);
  });

  it('propagates API failures to the caller', async () => {
    axiosInstance.post.mockRejectedValue(new Error('boom'));
    await expect(authService.login({ email: 'a@b.c', password: 'x' })).rejects.toThrow('boom');
  });
});
