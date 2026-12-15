import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext.jsx';

vi.mock('@/api/authService', () => ({
  getMe: vi.fn(),
}));

import * as authService from '@/api/authService';

const TOKEN_KEY = 'campusforge_token';
const USER_KEY = 'campusforge_user';

const Probe = () => {
  const { user, token, isAuthenticated, isLoading, sessionError, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="state">
        {isLoading ? 'loading' : isAuthenticated ? 'in' : 'out'}
      </span>
      <span data-testid="user">{user?.email || 'none'}</span>
      <span data-testid="token">{token || 'none'}</span>
      <span data-testid="sessionError">{sessionError ? 'yes' : 'no'}</span>
      <button type="button" onClick={() => login({ id: '1', email: 'a@b.c' }, 'tok-1')}>
        login-full
      </button>
      <button type="button" onClick={() => login({ id: '2', email: 'x@y.z' })}>
        login-tokenless
      </button>
      <button type="button" onClick={logout}>
        logout
      </button>
    </div>
  );
};

const renderProvider = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );

const state = () => screen.getByTestId('state').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('AuthProvider', () => {
  it('starts signed out with no stored session', async () => {
    renderProvider();
    await waitFor(() => expect(state()).toBe('out'));
    expect(authService.getMe).not.toHaveBeenCalled();
  });

  it('login stores user + token; logout clears both', async () => {
    renderProvider();
    await waitFor(() => expect(state()).toBe('out'));

    fireEvent.click(screen.getByText('login-full'));
    await waitFor(() => expect(state()).toBe('in'));
    expect(screen.getByTestId('user')).toHaveTextContent('a@b.c');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-1');
    expect(JSON.parse(localStorage.getItem(USER_KEY))).toMatchObject({ email: 'a@b.c' });

    fireEvent.click(screen.getByText('logout'));
    await waitFor(() => expect(state()).toBe('out'));
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });

  it('login without a token clears the previous session (no stale token kept)', async () => {
    localStorage.setItem(TOKEN_KEY, 'old-token');
    localStorage.setItem(USER_KEY, JSON.stringify({ id: '9', email: 'old@x.y' }));
    authService.getMe.mockResolvedValue({ user: { id: '9', email: 'old@x.y' } });

    renderProvider();
    await waitFor(() => expect(state()).toBe('in'));

    fireEvent.click(screen.getByText('login-tokenless'));
    await waitFor(() => expect(state()).toBe('out'));
    expect(screen.getByTestId('token')).toHaveTextContent('none');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('syncs a restored token against /me and replaces the cached user', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem(USER_KEY, JSON.stringify({ id: '1', email: 'stale@x.y' }));
    authService.getMe.mockResolvedValue({ user: { id: '1', email: 'fresh@x.y' } });

    renderProvider();
    expect(state()).toBe('loading');
    await waitFor(() => expect(state()).toBe('in'));
    expect(screen.getByTestId('user')).toHaveTextContent('fresh@x.y');
    expect(JSON.parse(localStorage.getItem(USER_KEY))).toMatchObject({ email: 'fresh@x.y' });
  });

  it('clears the session when /me rejects with 401', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem(USER_KEY, JSON.stringify({ id: '1', email: 'a@b.c' }));
    authService.getMe.mockRejectedValue({ response: { status: 401 } });

    renderProvider();
    await waitFor(() => expect(state()).toBe('out'));
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });

  it('keeps the session on network errors and records sessionError', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem(USER_KEY, JSON.stringify({ id: '1', email: 'a@b.c' }));
    authService.getMe.mockRejectedValue(new Error('Network Error'));

    renderProvider();
    await waitFor(() => expect(screen.getByTestId('sessionError')).toHaveTextContent('yes'));
    expect(state()).toBe('in');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok');
  });

  it('reacts to cross-tab logout via storage events', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem(USER_KEY, JSON.stringify({ id: '1', email: 'a@b.c' }));
    authService.getMe.mockResolvedValue({ user: { id: '1', email: 'a@b.c' } });

    renderProvider();
    await waitFor(() => expect(state()).toBe('in'));

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: TOKEN_KEY, newValue: null })
      );
    });
    await waitFor(() => expect(state()).toBe('out'));
  });
});
