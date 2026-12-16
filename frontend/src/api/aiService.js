import axiosInstance from './axiosInstance.js';

/**
 * Frontend AI service — communicates exclusively with our backend /api/ai/*
 * endpoints so LLM API keys remain strictly server-side.
 */

export const getAiStatus = async () => {
  const { data } = await axiosInstance.get('/ai/status');
  return data;
};

export const generateProjectIdeas = async (payload) => {
  const { data } = await axiosInstance.post('/ai/project-ideas', payload);
  return data;
};

export const generateProjectDescription = async (payload) => {
  const { data } = await axiosInstance.post('/ai/project-description', payload);
  return data;
};

export const getSkillRecommendations = async (payload) => {
  const { data } = await axiosInstance.post('/ai/skill-recommendations', payload);
  return data;
};

export const getTeammateMatches = async (payload) => {
  const { data } = await axiosInstance.post('/ai/teammate-matches', payload);
  return data;
};

export default {
  getAiStatus,
  generateProjectIdeas,
  generateProjectDescription,
  getSkillRecommendations,
  getTeammateMatches,
};
