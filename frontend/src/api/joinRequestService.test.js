import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axiosInstance.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

import axiosInstance from './axiosInstance.js';
import * as joinRequestService from './joinRequestService.js';

describe('joinRequestService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requestToJoinProject POSTs message to /projects/:id/join', async () => {
    const body = { success: true, joinRequest: { _id: 'jr1', status: 'pending' } };
    axiosInstance.post.mockResolvedValue({ data: body });

    const res = await joinRequestService.requestToJoinProject('p1', 'Excited to join!');
    expect(axiosInstance.post).toHaveBeenCalledWith('/projects/p1/join', {
      message: 'Excited to join!',
    });
    expect(res).toEqual(body);
  });

  it('getMyJoinRequests calls GET /join-requests/my with optional params', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, joinRequests: [] } });

    await joinRequestService.getMyJoinRequests({ status: 'pending', page: 2 });
    expect(axiosInstance.get).toHaveBeenCalledWith('/join-requests/my?status=pending&page=2');

    await joinRequestService.getMyJoinRequests({});
    expect(axiosInstance.get).toHaveBeenCalledWith('/join-requests/my');
  });

  it('getProjectRequests calls GET /projects/:id/requests', async () => {
    axiosInstance.get.mockResolvedValue({ data: { success: true, joinRequests: [] } });

    await joinRequestService.getProjectRequests('p1', { status: 'pending' });
    expect(axiosInstance.get).toHaveBeenCalledWith('/projects/p1/requests?status=pending');
  });

  it('acceptJoinRequest and rejectJoinRequest call PUT endpoints', async () => {
    axiosInstance.put.mockResolvedValue({ data: { success: true } });

    await joinRequestService.acceptJoinRequest('jr1');
    expect(axiosInstance.put).toHaveBeenCalledWith('/join-requests/jr1/accept');

    await joinRequestService.rejectJoinRequest('jr1');
    expect(axiosInstance.put).toHaveBeenCalledWith('/join-requests/jr1/reject');
  });
});
