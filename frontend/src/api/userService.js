import axiosInstance from './axiosInstance.js';

/**
 * User profile + discovery API service — the only frontend module that
 * knows these endpoints. Pages call services, never Axios directly.
 *
 * All functions resolve with the backend response body on success and
 * reject with the raw Axios error on failure (convert with getApiError).
 *
 *   getMyProfile(payload) -> { success, user }          (full, includes email)
 *   updateMyProfile(body) -> { success, user }
 *   getStudent(id)        -> { success, user }          (public projection)
 *   listStudents(params)  -> { success, users, pagination }
 */

/** Fetch the signed-in user's full profile. */
export const getMyProfile = async () => {
  const { data } = await axiosInstance.get('/users/me');
  return data;
};

/**
 * Update the signed-in user's profile (partial).
 * Only allowlisted fields are sent by callers; the backend enforces the
 * same allowlist server-side.
 */
export const updateMyProfile = async (payload) => {
  const { data } = await axiosInstance.put('/users/me', payload);
  return data;
};

/** Fetch another student's public profile by id. */
export const getStudent = async (id) => {
  const { data } = await axiosInstance.get(`/users/${encodeURIComponent(id)}`);
  return data;
};

/**
 * List/discover students.
 * @param {{search?: string, college?: string, department?: string,
 *          skills?: string, interests?: string, year?: number|string,
 *          page?: number, limit?: number}} params
 * Empty values are omitted from the query string.
 */
export const listStudents = async (params = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text === '') continue;
    query.set(key, text);
  }
  const suffix = query.toString();
  const { data } = await axiosInstance.get(`/users${suffix ? `?${suffix}` : ''}`);
  return data;
};

export default { getMyProfile, updateMyProfile, getStudent, listStudents };
