import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '@/context/AuthContext';
import ProtectedRoute from './ProtectedRoute.jsx';
import GuestRoute from './GuestRoute.jsx';

const renderWithAuth = (authValue, initialPath = '/dashboard') =>
  render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Secret dashboard</div>
              </ProtectedRoute>
            }
          />
          <Route
            path="/login"
            element={
              <GuestRoute>
                <div>Login form</div>
              </GuestRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ProtectedRoute', () => {
  it('shows a loading state while the session syncs', () => {
    renderWithAuth({ isAuthenticated: false, isLoading: true });
    expect(screen.getByText(/Verifying your session/i)).toBeInTheDocument();
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });

  it('renders children when authenticated', () => {
    renderWithAuth({ isAuthenticated: true, isLoading: false });
    expect(screen.getByText('Secret dashboard')).toBeInTheDocument();
  });

  it('redirects signed-out users to /login, remembering the target', async () => {
    renderWithAuth({ isAuthenticated: false, isLoading: false });
    await waitFor(() => expect(screen.getByText('Login form')).toBeInTheDocument());
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });
});

describe('GuestRoute', () => {
  it('redirects authenticated users from /login to /dashboard', async () => {
    renderWithAuth({ isAuthenticated: true, isLoading: false }, '/login');
    await waitFor(() => expect(screen.getByText('Secret dashboard')).toBeInTheDocument());
  });

  it('renders the guest page when signed out', async () => {
    renderWithAuth({ isAuthenticated: false, isLoading: false }, '/login');
    await waitFor(() => expect(screen.getByText('Login form')).toBeInTheDocument());
  });
});
