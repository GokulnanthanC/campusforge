import axiosInstance from './axiosInstance.js';

const buildQuery = (params = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text === '') continue;
    query.set(key, text);
  }
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
};

export const listProjectTasks = async (projectId, params = {}) => {
  const { data } = await axiosInstance.get(
    `/projects/${encodeURIComponent(projectId)}/tasks${buildQuery(params)}`
  );
  return data;
};

export const createTask = async (projectId, payload) => {
  const { data } = await axiosInstance.post(
    `/projects/${encodeURIComponent(projectId)}/tasks`,
    payload
  );
  return data;
};

export const getTask = async (taskId) => {
  const { data } = await axiosInstance.get(`/tasks/${encodeURIComponent(taskId)}`);
  return data;
};

export const updateTask = async (taskId, payload) => {
  const { data } = await axiosInstance.put(`/tasks/${encodeURIComponent(taskId)}`, payload);
  return data;
};

export const updateTaskStatus = async (taskId, status) => {
  const { data } = await axiosInstance.patch(
    `/tasks/${encodeURIComponent(taskId)}/status`,
    { status }
  );
  return data;
};

export const assignTask = async (taskId, assignedTo) => {
  const { data } = await axiosInstance.patch(
    `/tasks/${encodeURIComponent(taskId)}/assign`,
    { assignedTo }
  );
  return data;
};

export const deleteTask = async (taskId) => {
  const { data } = await axiosInstance.delete(`/tasks/${encodeURIComponent(taskId)}`);
  return data;
};

export default {
  listProjectTasks,
  createTask,
  getTask,
  updateTask,
  updateTaskStatus,
  assignTask,
  deleteTask,
};
