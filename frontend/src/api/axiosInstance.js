import axios from 'axios';

const axiosInstance = axios.create({
  baseURL: '/api',
  // Auth is Bearer-header based (no cookies), so credentials mode isn't needed.
});

// Attach the stored JWT to every request when logged in.
axiosInstance.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('campusforge_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // storage unavailable — send the request without a token
  }
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API Error:', error.response?.data || error.message);
    return Promise.reject(error);
  }
);

export default axiosInstance;