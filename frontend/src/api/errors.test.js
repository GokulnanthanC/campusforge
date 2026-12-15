import { describe, it, expect } from 'vitest';
import { getApiError } from './errors.js';

const axiosError = (status, data) => ({
  response: { status, data },
  message: 'Request failed',
});

describe('getApiError', () => {
  it('maps 400 validation details through', () => {
    const result = getApiError(
      axiosError(400, {
        success: false,
        message: 'Validation failed',
        details: { email: 'Please provide a valid email address' },
      })
    );
    expect(result.message).toBe('Validation failed');
    expect(result.details).toEqual({ email: 'Please provide a valid email address' });
    expect(result.status).toBe(400);
  });

  it('maps 401 to a generic message', () => {
    const result = getApiError(
      axiosError(401, { success: false, message: 'Invalid credentials' })
    );
    expect(result.message).toBe('Invalid email or password.');
    expect(result.details).toBeNull();
  });

  it('maps 409 duplicate email with the server message', () => {
    const result = getApiError(
      axiosError(409, { success: false, message: 'Email already registered' })
    );
    expect(result.message).toBe('Email already registered');
    expect(result.status).toBe(409);
  });

  it('maps 429 to a rate-limit message', () => {
    const result = getApiError(axiosError(429, { success: false, message: 'Too many attempts.' }));
    expect(result.message).toContain('Too many attempts');
  });

  it('hides 5xx internals behind a generic message', () => {
    const result = getApiError(
      axiosError(500, { success: false, message: 'E11000 duplicate key error...' })
    );
    expect(result.message).toContain('went wrong');
    expect(result.message).not.toContain('E11000');
  });

  it('handles network failures (no response)', () => {
    const result = getApiError(new Error('Network Error'));
    expect(result.message).toContain('Unable to reach the server');
    expect(result.status).toBeNull();
  });
});
