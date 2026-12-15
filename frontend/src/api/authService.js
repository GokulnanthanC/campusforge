import axiosInstance from './axiosInstance.js';

/**
 * Auth API service — the only frontend module that knows the auth endpoints.
 *
 * All functions resolve with the backend response body on success:
 *   register/login -> { success, token, user }
 *   getMe          -> { success, user }
 * and reject with the raw Axios error on failure. Pages convert failures
 * with getApiError() from ./errors.js before displaying them.
 *
 * No fake authentication: every call goes to the real backend API.
 */

/**
 * Register a new account.
 * @param {{fullName: string, email: string, password: string,
 *          collegeName?: string, department?: string, yearOfStudy?: number}} payload
 */
export const register = async (payload) => {
  const { data } = await axiosInstance.post('/auth/register', payload);
  return data;
};

/**
 * Log in with email + password.
 * @param {{email: string, password: string}} payload
 */
export const login = async (payload) => {
  const { data } = await axiosInstance.post('/auth/login', payload);
  return data;
};

/**
 * Fetch the currently authenticated user (requires a stored token).
 */
export const getMe = async () => {
  const { data } = await axiosInstance.get('/auth/me');
  return data;
};

export default { register, login, getMe };
