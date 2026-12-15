import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StudentDiscovery from './StudentDiscovery.jsx';

vi.mock('@/api/userService', () => ({
  listStudents: vi.fn(),
}));

import * as userService from '@/api/userService';

const ada = {
  _id: 'u1',
  fullName: 'Ada Lovelace',
  collegeName: 'Analytical Engines U',
  department: 'Mathematics',
  yearOfStudy: 2,
  bio: 'I compute things.',
  skills: ['React'],
  interests: ['AI'],
  profilePicture: '',
};

const paged = (users, page, totalPages, total) => ({
  success: true,
  users,
  pagination: {
    page,
    limit: 12,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('StudentDiscovery', () => {
  it('loads the first page and renders student cards', async () => {
    userService.listStudents.mockResolvedValue(paged([ada], 1, 1, 1));
    render(<StudentDiscovery />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(userService.listStudents).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 12 })
    );
  });

  it('sends the debounced search term to the API', async () => {
    const user = userEvent.setup();
    userService.listStudents.mockResolvedValue(paged([], 1, 1, 0));
    render(<StudentDiscovery />);

    await screen.findByText(/No students found/i);
    await user.type(screen.getByLabelText(/Search/i), 'ada');

    await waitFor(
      () =>
        expect(userService.listStudents).toHaveBeenCalledWith(
          expect.objectContaining({ search: 'ada', page: 1 })
        ),
      { timeout: 3000 }
    );
  });

  it('fetches the next page when Next is clicked', async () => {
    const user = userEvent.setup();
    userService.listStudents
      .mockResolvedValueOnce(paged([ada], 1, 2, 13))
      .mockResolvedValueOnce(paged([{ ...ada, _id: 'u2', fullName: 'Grace Hopper' }], 2, 2, 13));
    render(<StudentDiscovery />);

    await screen.findByText('Ada Lovelace');
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Next/i }));

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(userService.listStudents).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 })
    );
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument();
  });

  it('shows the empty state when no students match', async () => {
    userService.listStudents.mockResolvedValue(paged([], 1, 1, 0));
    render(<StudentDiscovery />);

    expect(await screen.findByText('No students found')).toBeInTheDocument();
    expect(screen.getByText(/No other students are on CampusForge yet/i)).toBeInTheDocument();
  });

  it('shows an error with retry, and retry reloads', async () => {
    const user = userEvent.setup();
    userService.listStudents
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce(paged([ada], 1, 1, 1));
    render(<StudentDiscovery />);

    expect(await screen.findByText(/Unable to reach the server/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  });
});
