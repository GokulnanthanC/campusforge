import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'campusforge_token';
export const USER_STORAGE_KEY = 'campusforge_user';

const AUTH_ENDPOINTS = ['/auth/login', '/auth/register'];

const getConfiguredApiOrigin = () => {
  const baseUrl = import.meta.env.VITE_API_BASE_URL;
  if (!baseUrl) return null;
  try {
    return new URL(baseUrl, window.location.origin).origin;
  } catch {
    return null;
  }
};

/**
 * True when a request targets our own frontend origin or the configured
 * VITE_API_BASE_URL origin. The stored JWT must never be attached to
 * arbitrary third-party URLs.
 */
const isSameOriginApiRequest = (config) => {
  const url = config?.url || '';

  // Relative URLs resolve against baseURL (/api or VITE_API_BASE_URL).
  if (!/^https?:\/\//i.test(url) && !url.startsWith('//')) {
    return true;
  }

  try {
    const base = config.baseURL
      ? new URL(config.baseURL, window.location.origin)
      : new URL(window.location.href);
    const resolved = new URL(url, base);
    const apiOrigin = getConfiguredApiOrigin();
    return (
      resolved.origin === window.location.origin ||
      (apiOrigin !== null && resolved.origin === apiOrigin)
    );
  } catch {
    return false;
  }
};

const isAuthEndpoint = (config) => {
  const url = (config?.url || '').replace(/^\/api(?=\/)/, '');
  return AUTH_ENDPOINTS.some((endpoint) => url === endpoint || url.startsWith(`${endpoint}?`));
};

/** Remove the persisted session (used when the server rejects the token). */
export const clearStoredSession = () => {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
};

const axiosInstance = axios.create({
  baseURL: (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, ''),
  timeout: 30000,
  // Auth is Bearer-header based (no cookies), so credentials mode isn't needed.
});

// Attach the stored JWT only to same-origin API requests.
axiosInstance.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token && isSameOriginApiRequest(config)) {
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
    const status = error.response?.status;

    // Dev-only, status-only diagnostics: never log bodies, headers, or
    // payloads (they can contain credentials or personal data).
    if (import.meta.env.DEV) {
      console.error(
        `API request failed (${status ?? 'network error'}):`,
        error.config?.method?.toUpperCase(),
        error.config?.url
      );
    }

    // A 401 on an authenticated API call means the stored session is dead
    // (expired/revoked/forged). Clear it so the app falls back to the
    // signed-out flow instead of trusting a stale token. Login/register
    // 401s are form errors, not session failures — leave those alone.
    if (status === 401 && !isAuthEndpoint(error.config)) {
      clearStoredSession();
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
