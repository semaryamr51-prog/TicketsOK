import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from './api.js';

const TOKEN_KEY = 'tickets_ok_access_token';
const AuthContext = createContext(null);

function storedToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
}

function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

function rememberToken(token, remember) {
  clearToken();
  (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
}

export function AuthProvider({ role, children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(() => (storedToken() ? 'loading' : 'guest'));

  useEffect(() => {
    const token = storedToken();
    if (!token) {
      setStatus('guest');
      return;
    }
    const controller = new AbortController();
    apiRequest('/api/auth/me', { token, signal: controller.signal })
      .then((result) => {
        if (result?.user?.role !== role) {
          clearToken();
          setUser(null);
          setStatus('guest');
          return;
        }
        setUser(result.user);
        setStatus('authenticated');
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        if (error.status === 401 || error.status === 403) {
          clearToken();
          setUser(null);
          setStatus('guest');
        } else {
          setStatus('unavailable');
        }
      });
    return () => controller.abort();
  }, [role]);

  const completeAuth = useCallback(async (path, payload, remember) => {
    const result = await apiRequest(`/api/auth/${path}`, { method: 'POST', body: payload });
    if (result?.user?.role !== role || !result?.accessToken) {
      throw new Error(`This account cannot sign in to the ${role} portal.`);
    }
    rememberToken(result.accessToken, remember);
    setUser(result.user);
    setStatus('authenticated');
    return result.user;
  }, [role]);

  const login = useCallback((email, password, remember = false) => completeAuth('login', { email: email.trim(), password }, remember), [completeAuth]);
  const register = useCallback((fullName, email, password, remember = false) => completeAuth('register', {
    fullName: fullName.trim(), email: email.trim(), password, role,
  }, remember), [completeAuth, role]);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setStatus('guest');
  }, []);

  const request = useCallback(async (path, options = {}) => {
    try {
      return await apiRequest(path, { ...options, token: storedToken() });
    } catch (error) {
      if (error.status === 401) {
        logout();
      }
      throw error;
    }
  }, [logout]);

  const value = useMemo(() => ({ role, user, status, login, register, logout, request, isAuthenticated: status === 'authenticated' }), [role, user, status, login, register, logout, request]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export function ProtectedRoute({ role, children, fallback = null }) {
  const { user, status } = useAuth();
  if (status !== 'authenticated' || (role && user?.role !== role)) return fallback;
  return children;
}
