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
import * as notificationService from './notificationService.js';

describe('notificationService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getNotifications builds query string and returns notifications', async () => {
    axiosInstance.get.mockResolvedValue({
      data: { success: true, notifications: [], unreadCount: 0 },
    });

    await notificationService.getNotifications({ unreadOnly: 'true', type: '', page: 1 });
    expect(axiosInstance.get).toHaveBeenCalledWith('/notifications?unreadOnly=true&page=1');

    await notificationService.getNotifications({});
    expect(axiosInstance.get).toHaveBeenCalledWith('/notifications');
  });

  it('createNotification, markAsRead, markAllAsRead, and deleteNotification call expected routes', async () => {
    axiosInstance.post.mockResolvedValue({ data: { success: true } });
    axiosInstance.put.mockResolvedValue({ data: { success: true } });
    axiosInstance.delete.mockResolvedValue({ data: { success: true } });

    await notificationService.createNotification({ title: 'Hello', message: 'World' });
    expect(axiosInstance.post).toHaveBeenCalledWith('/notifications', {
      title: 'Hello',
      message: 'World',
    });

    await notificationService.markAsRead('n1');
    expect(axiosInstance.put).toHaveBeenCalledWith('/notifications/n1/read');

    await notificationService.markAllAsRead();
    expect(axiosInstance.put).toHaveBeenCalledWith('/notifications/read-all');

    await notificationService.deleteNotification('n1');
    expect(axiosInstance.delete).toHaveBeenCalledWith('/notifications/n1');
  });
});
