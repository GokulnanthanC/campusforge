import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as authService from '@/api/authService';
import { getApiError } from '@/api/errors';
import { getSafeRedirectPath } from '@/utils/redirect';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

/**
 * Login page — posts to the real POST /api/auth/login endpoint via
 * authService. On success the returned session is stored and the user is
 * sent to the originally requested page (validated internal-only) or the
 * dashboard. Wrong credentials show the backend's generic error.
 */
const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);

    const errors = {};
    if (!email.trim()) errors.email = 'Email is required';
    if (!password) errors.password = 'Password is required';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const data = await authService.login({ email: email.trim(), password });
      login(data.user, data.token);
      navigate(getSafeRedirectPath(location.state?.from), { replace: true });
    } catch (error) {
      const apiError = getApiError(error);
      if (apiError.details) setFieldErrors(apiError.details);
      setFormError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container flex py-10 sm:py-14">
      <div className="mx-auto w-full max-w-md">
        <div className="cf-card p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Welcome back</h1>
          <p className="mt-2 text-sm text-ink-600">Log in to continue to CampusForge.</p>

          <Alert type="error" message={formError} onDismiss={() => setFormError(null)} className="mt-5" />

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <Input
              id="email"
              name="email"
              type="email"
              label="Email"
              autoComplete="email"
              placeholder="you@college.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldErrors.email}
              required
            />
            <Input
              id="password"
              name="password"
              type="password"
              label="Password"
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              required
            />

            <Button type="submit" loading={submitting} className="w-full !py-3 text-base">
              {submitting ? 'Logging in…' : 'Log in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-600">
            New to CampusForge?{' '}
            <Link to="/register" className="cf-link">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
