import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import Spinner from '@/components/ui/Spinner';

/**
 * Route guard for authenticated pages.
 *
 * - While AuthContext verifies the restored session (GET /api/auth/me),
 *   shows a loading state instead of bouncing a signed-in user on refresh.
 * - When signed out, redirects to /login and remembers the target in
 *   `state.from` (Login validates it as internal-only before honoring).
 * - When authenticated, renders the child route(s).
 */
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <Spinner label="Verifying your session…" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
};

export default ProtectedRoute;
