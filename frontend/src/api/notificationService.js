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

export const getNotifications = async (params = {}) => {
  const { data } = await axiosInstance.get(`/notifications${buildQuery(params)}`);
  return data;
};

export const createNotification = async (payload) => {
  const { data } = await axiosInstance.post('/notifications', payload);
  return data;
};

export const markAsRead = async (id) => {
  const { data } = await axiosInstance.put(`/notifications/${encodeURIComponent(id)}/read`);
  return data;
};

export const markAllAsRead = async () => {
  const { data } = await axiosInstance.put('/notifications/read-all');
  return data;
};

export const deleteNotification = async (id) => {
  const { data } = await axiosInstance.delete(`/notifications/${encodeURIComponent(id)}`);
  return data;
};

export default {
  getNotifications,
  createNotification,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
