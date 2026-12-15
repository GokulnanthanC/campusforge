import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as authService from '@/api/authService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const initialValues = {
  fullName: '',
  email: '',
  password: '',
  collegeName: '',
  department: '',
  yearOfStudy: '',
};

const validateClient = (values) => {
  const errors = {};
  if (!values.fullName.trim()) errors.fullName = 'Full name is required';
  if (!values.email.trim()) errors.email = 'Email is required';
  else if (!EMAIL_REGEX.test(values.email.trim())) errors.email = 'Please enter a valid email address';
  if (!values.password) errors.password = 'Password is required';
  else if (values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`;
  }
  if (values.collegeName.trim().length > 200) {
    errors.collegeName = 'College must be at most 200 characters';
  }
  if (values.department.trim().length > 100) {
    errors.department = 'Department must be at most 100 characters';
  }
  const year = Number(values.yearOfStudy);
  if (values.yearOfStudy !== '' && (!Number.isInteger(year) || year < 1 || year > 4)) {
    errors.yearOfStudy = 'Year of study must be between 1 and 4';
  }
  return errors;
};

/**
 * Registration page — posts to the real POST /api/auth/register endpoint
 * via authService. Server field errors render under their inputs; the
 * 409 duplicate-email and network errors render in the page alert.
 */
const Register = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);

    const clientErrors = validateClient(values);
    setFieldErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    const payload = {
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      password: values.password,
      collegeName: values.collegeName.trim() || undefined,
      department: values.department.trim() || undefined,
      yearOfStudy: values.yearOfStudy === '' ? undefined : Number(values.yearOfStudy),
    };

    setSubmitting(true);
    try {
      const data = await authService.register(payload);
      login(data.user, data.token);
      navigate('/dashboard', { replace: true });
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
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Create your account</h1>
          <p className="mt-2 text-sm text-ink-600">
            Join CampusForge to collaborate on student projects.
          </p>

          <Alert type="error" message={formError} onDismiss={() => setFormError(null)} className="mt-5" />

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <Input
              id="fullName"
              name="fullName"
              label="Full name"
              autoComplete="name"
              placeholder="Ada Lovelace"
              value={values.fullName}
              onChange={handleChange}
              error={fieldErrors.fullName}
              required
            />
            <Input
              id="email"
              name="email"
              type="email"
              label="Email"
              autoComplete="email"
              placeholder="you@college.edu"
              value={values.email}
              onChange={handleChange}
              error={fieldErrors.email}
              required
            />
            <Input
              id="password"
              name="password"
              type="password"
              label="Password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={values.password}
              onChange={handleChange}
              error={fieldErrors.password}
              hint="Use at least 8 characters."
              required
            />
            <Input
              id="collegeName"
              name="collegeName"
              label="College"
              autoComplete="organization"
              placeholder="Your college or university"
              value={values.collegeName}
              onChange={handleChange}
              error={fieldErrors.collegeName}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="department"
                name="department"
                label="Department"
                placeholder="Computer Science"
                value={values.department}
                onChange={handleChange}
                error={fieldErrors.department}
              />
              <div>
                <label htmlFor="yearOfStudy" className="cf-label">
                  Year of study
                </label>
                <select
                  id="yearOfStudy"
                  name="yearOfStudy"
                  className={`cf-input ${fieldErrors.yearOfStudy ? 'cf-input-error' : ''}`}
                  value={values.yearOfStudy}
                  onChange={handleChange}
                  aria-invalid={fieldErrors.yearOfStudy ? 'true' : undefined}
                  aria-describedby={fieldErrors.yearOfStudy ? 'yearOfStudy-error' : undefined}
                >
                  <option value="">Select year</option>
                  <option value="1">1st year</option>
                  <option value="2">2nd year</option>
                  <option value="3">3rd year</option>
                  <option value="4">4th year</option>
                </select>
                {fieldErrors.yearOfStudy && (
                  <p id="yearOfStudy-error" role="alert" className="cf-field-error">
                    {fieldErrors.yearOfStudy}
                  </p>
                )}
              </div>
            </div>

            <Button type="submit" loading={submitting} className="w-full !py-3 text-base">
              {submitting ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-600">
            Already have an account?{' '}
            <Link to="/login" className="cf-link">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;
