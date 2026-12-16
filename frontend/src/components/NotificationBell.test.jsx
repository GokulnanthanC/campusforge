import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import NotificationBell from './NotificationBell.jsx';

vi.mock('@/api/notificationService', () => ({
  getNotifications: vi.fn(),
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
}));

import * as notificationService from '@/api/notificationService';

const sampleNotifications = [
  {
    _id: 'n1',
    title: 'New join request',
    message: 'Bob requested to join Campus Study Matcher.',
    type: 'join_request_received',
    relatedProject: { _id: 'p1', title: 'Campus Study Matcher' },
    isRead: false,
    createdAt: new Date().toISOString(),
  },
  {
    _id: 'n2',
    title: 'New task assigned',
    message: 'Alice assigned you Build API.',
    type: 'task_assigned',
    relatedProject: { _id: 'p1', title: 'Campus Study Matcher' },
    isRead: true,
    createdAt: new Date().toISOString(),
  },
];

const renderBell = () =>
  render(
    <MemoryRouter
      initialEntries={['/dashboard']}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/dashboard" element={<NotificationBell />} />
        <Route path="/projects/:id/requests" element={<div>Incoming Requests View</div>} />
        <Route path="/notifications" element={<div>All Notifications View</div>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('NotificationBell', () => {
  it('displays unread badge count, opens dropdown, and marks clicked notification as read', async () => {
    const user = userEvent.setup();
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      notifications: sampleNotifications,
      unreadCount: 1,
    });
    notificationService.markAsRead.mockResolvedValue({
      success: true,
      unreadCount: 0,
    });

    renderBell();

    const badge = await screen.findByTestId('unread-notification-badge');
    expect(badge).toHaveTextContent('1');

    await user.click(screen.getByRole('button', { name: /Notifications/i }));

    expect(screen.getByRole('region', { name: /Notification dropdown/i })).toBeInTheDocument();
    expect(screen.getByText('New join request')).toBeInTheDocument();

    await user.click(screen.getByText('New join request'));

    await waitFor(() => expect(notificationService.markAsRead).toHaveBeenCalledWith('n1'));
    expect(await screen.findByText('Incoming Requests View')).toBeInTheDocument();
  });

  it('marks all notifications as read from the dropdown', async () => {
    const user = userEvent.setup();
    notificationService.getNotifications.mockResolvedValue({
      success: true,
      notifications: sampleNotifications,
      unreadCount: 1,
    });
    notificationService.markAllAsRead.mockResolvedValue({
      success: true,
      unreadCount: 0,
    });

    renderBell();

    await screen.findByTestId('unread-notification-badge');
    await user.click(screen.getByRole('button', { name: /Notifications/i }));
    await user.click(screen.getByRole('button', { name: /Mark all as read/i }));

    await waitFor(() => expect(notificationService.markAllAsRead).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.queryByTestId('unread-notification-badge')).not.toBeInTheDocument()
    );
  });
});
