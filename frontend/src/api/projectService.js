import axiosInstance from './axiosInstance.js';

/**
 * Project Management API service — the only frontend module that knows
 * the /projects endpoints. Pages call services, never Axios directly.
 */

export const createProject = async (payload) => {
  const { data } = await axiosInstance.post('/projects', payload);
  return data;
};

export const listProjects = async (params = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text === '') continue;
    query.set(key, text);
  }
  const suffix = query.toString();
  const { data } = await axiosInstance.get(`/projects${suffix ? `?${suffix}` : ''}`);
  return data;
};

export const getProject = async (id) => {
  const { data } = await axiosInstance.get(`/projects/${encodeURIComponent(id)}`);
  return data;
};

export const updateProject = async (id, payload) => {
  const { data } = await axiosInstance.put(`/projects/${encodeURIComponent(id)}`, payload);
  return data;
};

export const deleteProject = async (id) => {
  const { data } = await axiosInstance.delete(`/projects/${encodeURIComponent(id)}`);
  return data;
};

export default {
  createProject,
  listProjects,
  getProject,
  updateProject,
  deleteProject,
};
