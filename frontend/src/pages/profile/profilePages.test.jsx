import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import MyProfile from './MyProfile.jsx';
import EditProfile, { parseCommaList } from './EditProfile.jsx';

vi.mock('@/api/userService', () => ({
  getMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
}));

import * as userService from '@/api/userService';

const me = {
  _id: 'me1',
  fullName: 'Ada Lovelace',
  email: 'ada@example.com',
  collegeName: 'Analytical Engines U',
  department: 'Mathematics',
  yearOfStudy: 2,
  bio: 'I compute things.',
  skills: ['React', 'Node.js'],
  interests: ['AI'],
  profilePicture: '',
  role: 'student',
};

const renderPage = ({ profileElement, editElement, initialPath = '/profile' }) => {
  const refreshUser = vi.fn();
  const utils = render(
    <AuthContext.Provider value={{ refreshUser, login: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/profile" element={profileElement} />
          <Route path="/profile/edit" element={editElement} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return { ...utils, refreshUser };
};

const renderMyProfile = () =>
  renderPage({
    profileElement: <MyProfile />,
    editElement: <div>Edit landing</div>,
    initialPath: '/profile',
  });

const renderEditProfile = () =>
  renderPage({
    profileElement: <div>Profile landing</div>,
    editElement: <EditProfile />,
    initialPath: '/profile/edit',
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('parseCommaList', () => {
  it('trims, drops empties, and dedupes case-insensitively', () => {
    expect(parseCommaList(' React, Node.js, , react ,Python ')).toEqual([
      'React',
      'Node.js',
      'Python',
    ]);
    expect(parseCommaList('')).toEqual([]);
  });
});

describe('MyProfile', () => {
  it('renders the full profile including email', async () => {
    userService.getMyProfile.mockResolvedValue({ success: true, user: me });
    renderMyProfile();

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByText('Analytical Engines U')).toBeInTheDocument();
    expect(screen.getByText('2nd year')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.queryByText(/password/i)).not.toBeInTheDocument();
  });

  it('shows placeholders for missing fields', async () => {
    userService.getMyProfile.mockResolvedValue({
      success: true,
      user: { ...me, collegeName: '', department: '', yearOfStudy: undefined, bio: '', skills: [], interests: [] },
    });
    renderMyProfile();

    expect(await screen.findByText(/No bio yet/i)).toBeInTheDocument();
    expect(screen.getByText('No skills listed yet.')).toBeInTheDocument();
    expect(screen.getByText('No interests listed yet.')).toBeInTheDocument();
  });

  it('shows an error with retry on failure', async () => {
    const user = userEvent.setup();
    userService.getMyProfile
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ success: true, user: me });
    renderMyProfile();

    expect(await screen.findByText(/Unable to reach the server/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  });
});

describe('EditProfile', () => {
  it('prefills the form, maps comma strings to arrays, refreshes, and navigates', async () => {
    const user = userEvent.setup();
    userService.getMyProfile.mockResolvedValue({ success: true, user: me });
    userService.updateMyProfile.mockResolvedValue({
      success: true,
      user: { ...me, bio: 'Updated bio', skills: ['React', 'Python'] },
    });
    const { refreshUser } = renderEditProfile();

    // Prefill from /me
    expect(await screen.findByDisplayValue('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByDisplayValue('React, Node.js')).toBeInTheDocument();

    const bio = screen.getByLabelText(/Bio/i);
    await user.clear(bio);
    await user.type(bio, 'Updated bio');

    const skills = screen.getByLabelText(/Technical skills/i);
    await user.clear(skills);
    await user.type(skills, 'React, Python, react');

    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    await waitFor(() =>
      expect(userService.updateMyProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: 'Ada Lovelace',
          bio: 'Updated bio',
          skills: ['React', 'Python'],
          interests: ['AI'],
        })
      )
    );
    expect(refreshUser).toHaveBeenCalledWith(
      expect.objectContaining({ bio: 'Updated bio' })
    );
    expect(await screen.findByText('Profile landing')).toBeInTheDocument();
  });

  it('renders server validation details under their fields', async () => {
    const user = userEvent.setup();
    userService.getMyProfile.mockResolvedValue({ success: true, user: me });
    userService.updateMyProfile.mockRejectedValue({
      response: {
        status: 400,
        data: {
          success: false,
          message: 'Validation failed',
          details: { bio: 'Bio must be at most 500 characters' },
        },
      },
    });
    renderEditProfile();

    await screen.findByDisplayValue('Ada Lovelace');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    expect(await screen.findByText('Bio must be at most 500 characters')).toBeInTheDocument();
  });
});
