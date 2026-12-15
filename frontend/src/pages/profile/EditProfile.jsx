import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as userService from '@/api/userService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';

const MAX_LIST_ITEMS = 20;

/** "React, Node.js, , react" -> ['React', 'Node.js'] (trim, drop empties, case-insensitive dedupe). */
export const parseCommaList = (value) => {
  const seen = new Set();
  const result = [];
  for (const part of String(value || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
};

const validateClient = (values) => {
  const errors = {};
  if (!values.fullName.trim()) errors.fullName = 'Full name is required';
  else if (values.fullName.trim().length > 100) errors.fullName = 'Full name must be at most 100 characters';
  if (values.collegeName.trim().length > 200) errors.collegeName = 'College must be at most 200 characters';
  if (values.department.trim().length > 100) errors.department = 'Department must be at most 100 characters';
  if (values.bio.trim().length > 500) errors.bio = 'Bio must be at most 500 characters';
  if (values.profilePicture.trim()) {
    let valid = false;
    try {
      valid = new URL(values.profilePicture.trim()).protocol === 'https:';
    } catch {
      valid = false;
    }
    if (!valid) errors.profilePicture = 'Profile picture must be a valid https URL';
  }
  if (values.yearOfStudy !== '') {
    const year = Number(values.yearOfStudy);
    if (!Number.isInteger(year) || year < 1 || year > 4) {
      errors.yearOfStudy = 'Year of study must be between 1 and 4';
    }
  }
  for (const field of ['skills', 'interests']) {
    const items = parseCommaList(values[field]);
    if (items.length > MAX_LIST_ITEMS) {
      errors[field] = `Use at most ${MAX_LIST_ITEMS} ${field}`;
    } else if (items.some((item) => item.length > 50)) {
      errors[field] = 'Each item must be at most 50 characters';
    }
  }
  return errors;
};

/**
 * Edit Profile (/profile/edit): prefilled from GET /api/users/me, saves via
 * PUT /api/users/me. On success the AuthContext cache is refreshed and the
 * user returns to /profile with a confirmation banner.
 */
const EditProfile = () => {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await userService.getMyProfile();
        if (cancelled) return;
        setValues({
          fullName: data.user.fullName || '',
          collegeName: data.user.collegeName || '',
          department: data.user.department || '',
          yearOfStudy: data.user.yearOfStudy ?? '',
          bio: data.user.bio || '',
          profilePicture: data.user.profilePicture || '',
          skills: (data.user.skills || []).join(', '),
          interests: (data.user.interests || []).join(', '),
        });
      } catch (err) {
        if (!cancelled) setLoadError(getApiError(err).message);
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
      collegeName: values.collegeName.trim(),
      department: values.department.trim(),
      yearOfStudy: values.yearOfStudy === '' ? null : Number(values.yearOfStudy),
      bio: values.bio.trim(),
      profilePicture: values.profilePicture.trim(),
      skills: parseCommaList(values.skills),
      interests: parseCommaList(values.interests),
    };

    setSubmitting(true);
    try {
      const data = await userService.updateMyProfile(payload);
      refreshUser(data.user);
      navigate('/profile', { replace: true, state: { saved: true } });
    } catch (err) {
      const apiError = getApiError(err);
      if (apiError.details) setFieldErrors(apiError.details);
      setFormError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProfile) {
    return <Spinner label="Loading your profile…" />;
  }

  if (loadError || !values) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert type="error" message={loadError || 'We could not load your profile. Please try again.'} />
        <div className="text-center">
          <Link to="/profile" className="cf-btn-secondary">
            Back to My Profile
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">Edit Profile</h1>
        <p className="mt-1 text-sm text-ink-600">
          Keep your college, department, and skills up to date so teammates can find you.
        </p>
      </div>

      <Card>
        <Alert type="error" message={formError} onDismiss={() => setFormError(null)} className="mb-5" />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            id="fullName"
            name="fullName"
            label="Full name"
            autoComplete="name"
            value={values.fullName}
            onChange={handleChange}
            error={fieldErrors.fullName}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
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
            <Input
              id="department"
              name="department"
              label="Department"
              placeholder="Computer Science"
              value={values.department}
              onChange={handleChange}
              error={fieldErrors.department}
            />
          </div>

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

          <div>
            <label htmlFor="bio" className="cf-label">
              Bio
            </label>
            <textarea
              id="bio"
              name="bio"
              rows={4}
              maxLength={500}
              className={`cf-input resize-y ${fieldErrors.bio ? 'cf-input-error' : ''}`}
              placeholder="A sentence or two about what you are building and learning."
              value={values.bio}
              onChange={handleChange}
              aria-invalid={fieldErrors.bio ? 'true' : undefined}
              aria-describedby={fieldErrors.bio ? 'bio-error' : 'bio-hint'}
            />
            {fieldErrors.bio ? (
              <p id="bio-error" role="alert" className="cf-field-error">
                {fieldErrors.bio}
              </p>
            ) : (
              <p id="bio-hint" className="mt-1.5 text-sm text-ink-500">
                {values.bio.length}/500 characters
              </p>
            )}
          </div>

          <Input
            id="profilePicture"
            name="profilePicture"
            label="Profile picture URL"
            type="url"
            placeholder="https://…"
            hint="Must be a secure https URL. Leave empty to use your initials."
            value={values.profilePicture}
            onChange={handleChange}
            error={fieldErrors.profilePicture}
          />

          <Input
            id="skills"
            name="skills"
            label="Technical skills"
            placeholder="React, Node.js, Python"
            hint="Separate skills with commas (up to 20)."
            value={values.skills}
            onChange={handleChange}
            error={fieldErrors.skills}
          />

          <Input
            id="interests"
            name="interests"
            label="Interests"
            placeholder="AI, robotics, music"
            hint="Separate interests with commas (up to 20)."
            value={values.interests}
            onChange={handleChange}
            error={fieldErrors.interests}
          />

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <Link to="/profile" className="cf-btn-secondary">
              Cancel
            </Link>
            <Button type="submit" loading={submitting}>
              {submitting ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default EditProfile;
