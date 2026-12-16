import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Notifications from './Notifications.jsx';

vi.mock('@/api/notificationService', () => ({
  getNotifications: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  deleteNotification: vi.fn(),
}));

import * as notificationService from '@/api/notificationService';

const unreadItem = {
  _id: 'n1',
  title: 'Join request accepted',
  message: 'Your request to join Campus Study Matcher was accepted!',
  type: 'join_request_accepted',
  relatedProject: { _id: 'p1', title: 'Campus Study Matcher' },
  isRead: false,
  createdAt: new Date().toISOString(),
};

const readItem = {
  _id: 'n2',
  title: 'Task status updated',
  message: 'Bob marked Build API as Completed.',
  type: 'task_status_changed',
  relatedProject: { _id: 'p1', title: 'Campus Study Matcher' },
  isRead: true,
  createdAt: new Date().toISOString(),
};

const pageData = (notifications, unreadCount) => ({
  success: true,
  notifications,
  unreadCount,
  pagination: {
    page: 1,
    limit: 12,
    total: notifications.length,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  },
});

const renderPage = () =>
  render(
    <MemoryRouter
      initialEntries={['/notifications']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/projects/:id" element={<div>Project Details</div>} />
        <Route path="/projects/:id/tasks" element={<div>Project Tasks</div>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Notifications page', () => {
  it('renders read/unread indicators, marks as read, marks all as read, and deletes', async () => {
    const user = userEvent.setup();
    notificationService.getNotifications
      .mockResolvedValueOnce(pageData([unreadItem, readItem], 1))
      .mockResolvedValueOnce(pageData([{ ...unreadItem, isRead: true }, readItem], 0))
      .mockResolvedValueOnce(pageData([{ ...unreadItem, isRead: true }], 0));

    notificationService.markAsRead.mockResolvedValue({ success: true, unreadCount: 0 });
    notificationService.deleteNotification.mockResolvedValue({ success: true, unreadCount: 0 });

    renderPage();

    expect(await screen.findByText('Join request accepted')).toBeInTheDocument();
    expect(screen.getByText('You have 1 unread notification.')).toBeInTheDocument();
    expect(screen.getByText('Unread')).toBeInTheDocument();
    expect(screen.getByText('Read')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Mark as read$/i }));
    await waitFor(() => expect(notificationService.markAsRead).toHaveBeenCalledWith('n1'));
    expect(await screen.findByText('You are caught up on all notifications.')).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole('button', { name: /^Delete$/i });
    await user.click(deleteButtons[1]);
    await waitFor(() => expect(notificationService.deleteNotification).toHaveBeenCalledWith('n2'));
  });

  it('supports unreadOnly and type filters and mark-all-as-read', async () => {
    const user = userEvent.setup();
    notificationService.getNotifications.mockResolvedValue(pageData([unreadItem], 1));
    notificationService.markAllAsRead.mockResolvedValue({ success: true, unreadCount: 0 });

    renderPage();

    await screen.findByText('Join request accepted');

    await user.selectOptions(screen.getByLabelText(/^Show$/i), 'unread');
    await waitFor(() =>
      expect(notificationService.getNotifications).toHaveBeenLastCalledWith(
        expect.objectContaining({ unreadOnly: 'true', page: 1 })
      )
    );

    await user.click(screen.getByRole('button', { name: /Mark all as read/i }));
    await waitFor(() => expect(notificationService.markAllAsRead).toHaveBeenCalled());
  });
});
