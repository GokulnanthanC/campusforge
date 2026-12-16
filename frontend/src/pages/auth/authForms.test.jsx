import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import Login from './Login.jsx';
import Register from './Register.jsx';

vi.mock('@/api/authService', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getMe: vi.fn(),
}));

import * as authService from '@/api/authService';

const fakeUser = { id: '1', fullName: 'Ada Lovelace', email: 'ada@example.com' };

const renderForm = (element, { from } = {}) => {
  const loginFn = vi.fn();
  const utils = render(
    <AuthContext.Provider value={{ login: loginFn, logout: vi.fn() }}>
      <MemoryRouter
        initialEntries={[{ pathname: element === 'login' ? '/login' : '/register', state: from ? { from } : undefined }]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/login" element={element === 'login' ? <Login /> : null} />
          <Route path="/register" element={element === 'register' ? <Register /> : null} />
          <Route path="/dashboard" element={<div>Dashboard landing</div>} />
          <Route path="/settings" element={<div>Settings landing</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return { ...utils, loginFn };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Login page', () => {
  it('logs in via the API, stores the session, and navigates to /dashboard', async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({ success: true, token: 'tok', user: fakeUser });
    const { loginFn } = renderForm('login');

    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /Log in/i }));

    await waitFor(() => expect(screen.getByText('Dashboard landing')).toBeInTheDocument());
    expect(authService.login).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'password123',
    });
    expect(loginFn).toHaveBeenCalledWith(fakeUser, 'tok');
  });

  it('honors a safe internal redirect-back target', async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({ success: true, token: 'tok', user: fakeUser });
    renderForm('login', { from: { pathname: '/settings' } });

    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /Log in/i }));

    await waitFor(() => expect(screen.getByText('Settings landing')).toBeInTheDocument());
  });

  it('rejects an external redirect-back target (open-redirect guard)', async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({ success: true, token: 'tok', user: fakeUser });
    renderForm('login', { from: '//evil.example/phish' });

    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /Log in/i }));

    await waitFor(() => expect(screen.getByText('Dashboard landing')).toBeInTheDocument());
  });

  it('shows the generic error on invalid credentials without navigating', async () => {
    const user = userEvent.setup();
    authService.login.mockRejectedValue({
      response: { status: 401, data: { success: false, message: 'Invalid credentials' } },
    });
    renderForm('login');

    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'wrong-password');
    await user.click(screen.getByRole('button', { name: /Log in/i }));

    await screen.findByText(/Invalid email or password/i);
    expect(screen.queryByText('Dashboard landing')).not.toBeInTheDocument();
  });

  it('blocks empty submissions client-side', async () => {
    const user = userEvent.setup();
    renderForm('login');

    await user.click(screen.getByRole('button', { name: /Log in/i }));

    expect(await screen.findAllByRole('alert')).toHaveLength(2); // email + password field errors
    expect(authService.login).not.toHaveBeenCalled();
  });
});

describe('Register page', () => {
  it('registers via the API, stores the session, and navigates to /dashboard', async () => {
    const user = userEvent.setup();
    authService.register.mockResolvedValue({ success: true, token: 'tok', user: fakeUser });
    const { loginFn } = renderForm('register');

    await user.type(screen.getByLabelText(/Full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    await user.type(screen.getByLabelText(/College/i), 'Analytical Engines U');
    await user.type(screen.getByLabelText(/Department/i), 'Mathematics');
    await user.selectOptions(screen.getByLabelText(/Year of study/i), '2');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    await waitFor(() => expect(screen.getByText('Dashboard landing')).toBeInTheDocument());
    expect(authService.register).toHaveBeenCalledWith({
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'password123',
      collegeName: 'Analytical Engines U',
      department: 'Mathematics',
      yearOfStudy: 2,
    });
    expect(loginFn).toHaveBeenCalledWith(fakeUser, 'tok');
  });

  it('renders server validation details under the matching fields', async () => {
    const user = userEvent.setup();
    authService.register.mockRejectedValue({
      response: {
        status: 400,
        data: {
          success: false,
          message: 'Validation failed',
          details: { email: 'Please provide a valid email address' },
        },
      },
    });
    renderForm('register');

    await user.type(screen.getByLabelText(/Full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/^Email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    // Client-side format check fires first for this input, so the server
    // path is exercised with a payload that passes client validation:
    await user.clear(screen.getByLabelText(/^Email/i));
    await user.type(screen.getByLabelText(/^Email/i), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    expect(await screen.findByText('Please provide a valid email address')).toBeInTheDocument();
  });

  it('shows the duplicate-email message on 409', async () => {
    const user = userEvent.setup();
    authService.register.mockRejectedValue({
      response: { status: 409, data: { success: false, message: 'Email already registered' } },
    });
    renderForm('register');

    await user.type(screen.getByLabelText(/Full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    expect(await screen.findByText('Email already registered')).toBeInTheDocument();
  });

  it('shows a network error when the server is unreachable', async () => {
    const user = userEvent.setup();
    authService.register.mockRejectedValue(new Error('Network Error'));
    renderForm('register');

    await user.type(screen.getByLabelText(/Full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/Email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'password123');
    await user.click(screen.getByRole('button', { name: /Create account/i }));

    expect(await screen.findByText(/Unable to reach the server/i)).toBeInTheDocument();
  });
});
