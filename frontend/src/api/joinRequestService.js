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

export const requestToJoinProject = async (projectId, message = '') => {
  const { data } = await axiosInstance.post(
    `/projects/${encodeURIComponent(projectId)}/join`,
    { message }
  );
  return data;
};

export const getMyJoinRequests = async (params = {}) => {
  const { data } = await axiosInstance.get(`/join-requests/my${buildQuery(params)}`);
  return data;
};

export const getProjectRequests = async (projectId, params = {}) => {
  const { data } = await axiosInstance.get(
    `/projects/${encodeURIComponent(projectId)}/requests${buildQuery(params)}`
  );
  return data;
};

export const acceptJoinRequest = async (requestId) => {
  const { data } = await axiosInstance.put(
    `/join-requests/${encodeURIComponent(requestId)}/accept`
  );
  return data;
};

export const rejectJoinRequest = async (requestId) => {
  const { data } = await axiosInstance.put(
    `/join-requests/${encodeURIComponent(requestId)}/reject`
  );
  return data;
};

export default {
  requestToJoinProject,
  getMyJoinRequests,
  getProjectRequests,
  acceptJoinRequest,
  rejectJoinRequest,
};
