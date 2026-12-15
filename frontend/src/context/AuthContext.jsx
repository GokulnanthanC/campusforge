import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as authService from '@/api/authService';
import {
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  clearStoredSession,
} from '@/api/axiosInstance';

export const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const TOKEN_KEY = TOKEN_STORAGE_KEY;
const USER_KEY = USER_STORAGE_KEY;

const readStored = (key, { json = false } = {}) => {
  try {
    const value = localStorage.getItem(key);
    if (value == null) return null;
    return json ? JSON.parse(value) : value;
  } catch {
    return null;
  }
};

const writeStored = (key, value, { json = false } = {}) => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, json ? JSON.stringify(value) : value);
  } catch {
    // storage unavailable (e.g. private mode) — app still works in-memory
  }
};

/**
 * Auth state with server-verified sessions.
 *
 * The cached user in localStorage is only a rendering hint — it is never
 * proof of authorization. When a token exists, the session is verified
 * against GET /api/auth/me on mount: success replaces the cached user with
 * the server profile, a 401 clears the session, and a network/5xx failure
 * keeps the session (the user sees an error state instead of a forced
 * logout). `isLoading` is true until that first sync settles so route
 * guards don't redirect signed-in users during a refresh.
 */
export const AuthProvider = ({ children }) => {
  // Cached values hydrate the UI instantly; the mount sync below is the
  // actual verification step.
  const [user, setUser] = useState(() => readStored(USER_KEY, { json: true }));
  const [token, setTokenState] = useState(() => readStored(TOKEN_KEY));
  const [isLoading, setIsLoading] = useState(() => Boolean(readStored(TOKEN_KEY)));
  const [sessionError, setSessionError] = useState(null);

  // Guards against applying a sync result after unmount or after the user
  // has already logged in/out manually.
  const syncGeneration = useRef(0);

  const applySession = useCallback((userData, authToken) => {
    syncGeneration.current += 1;
    setUser(userData ?? null);
    setTokenState(authToken ?? null);
    setSessionError(null);
    setIsLoading(false);
    writeStored(USER_KEY, userData, { json: true });
    writeStored(TOKEN_KEY, authToken);
  }, []);

  const logout = useCallback(() => {
    syncGeneration.current += 1;
    setUser(null);
    setTokenState(null);
    setSessionError(null);
    setIsLoading(false);
    clearStoredSession();
  }, []);

  /**
   * Store a session returned by the real API (register/login).
   * Calling it with no token clears any previous session instead of
   * silently keeping the old token.
   */
  const login = useCallback(
    (userData, authToken) => {
      if (!authToken) {
        logout();
        return;
      }
      applySession(userData, authToken);
    },
    [applySession, logout]
  );

  /**
   * Replace the cached user with a fresh server profile (e.g. after a
   * profile update) without touching the token. No-op when signed out.
   */
  const refreshUser = useCallback((userData) => {
    if (!userData) return;
    setUser(userData);
    writeStored(USER_KEY, userData, { json: true });
  }, []);

  // Verify a restored token against the server exactly once on mount.
  useEffect(() => {
    const storedToken = readStored(TOKEN_KEY);
    if (!storedToken) {
      setIsLoading(false);
      return undefined;
    }

    const generation = syncGeneration.current;
    let cancelled = false;

    authService
      .getMe()
      .then((data) => {
        if (cancelled || syncGeneration.current !== generation) return;
        setUser(data.user);
        setSessionError(null);
        writeStored(USER_KEY, data.user, { json: true });
        setIsLoading(false);
      })
      .catch((error) => {
        if (cancelled || syncGeneration.current !== generation) return;
        setIsLoading(false);
        if (error?.response?.status === 401) {
          // Dead session: clear everything. The axios interceptor does
          // the same, but this covers the mount-sync path directly.
          setUser(null);
          setTokenState(null);
          clearStoredSession();
        } else {
          // Network/5xx: keep the cached session, surface the problem.
          setSessionError(error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab sync: login/logout in another tab updates this one so no tab
  // shows a phantom signed-in state with a dead token.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === TOKEN_KEY) {
        if (!event.newValue) {
          syncGeneration.current += 1;
          setUser(null);
          setTokenState(null);
          setSessionError(null);
          setIsLoading(false);
        } else {
          setTokenState(event.newValue);
          setUser(readStored(USER_KEY, { json: true }));
          setSessionError(null);
        }
      } else if (event.key === USER_KEY && event.newValue) {
        try {
          setUser(JSON.parse(event.newValue));
        } catch {
          // ignore malformed cross-tab payloads
        }
      }
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const isAuthenticated = Boolean(token);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isLoading,
        sessionError,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
