import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadStoredAuth = useCallback(() => {
    const storedUser = localStorage.getItem('auth_user');
    const storedRole = localStorage.getItem('auth_role');
    const storedToken = localStorage.getItem('auth_token');

    // Admin sessions have no backing User record, so `auth_user` is never
    // written for them — gate restoration on the role, not the user object.
    if (storedRole) {
      setUser(storedUser ? JSON.parse(storedUser) : null);
      setRole(storedRole);
      setToken(storedToken);
      if (storedToken) {
        api.defaults.headers.common.Authorization = `Bearer ${storedToken}`;
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStoredAuth();
  }, [loadStoredAuth]);


  const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

  const login = async (data) => {
    const payload = { ...data, email: normalizeEmail(data.email) };
    const response = await api.post('/login', payload);
    const { user: userData, role: userRole, token: authToken } = response.data;

    if (userData || authToken) {
      if (userData) {
        setUser(userData);
        localStorage.setItem('auth_user', JSON.stringify(userData));
      }
      setRole(userRole);
      setToken(authToken || null);
      localStorage.setItem('auth_role', userRole);
      localStorage.setItem('auth_token', authToken || '');
      if (authToken) {
        api.defaults.headers.common.Authorization = `Bearer ${authToken}`;
      }
    }

    return response;
  };

  const register = async (data) => {
    const response = await api.post('/register', { ...data, email: normalizeEmail(data.email) });
    const { user: userData, role: userRole, token: authToken } = response.data;

    if (userData || authToken) {
      if (userData) {
        setUser(userData);
        localStorage.setItem('auth_user', JSON.stringify(userData));
      }
      setRole(userRole);
      setToken(authToken || null);
      localStorage.setItem('auth_role', userRole);
      localStorage.setItem('auth_token', authToken || '');
      if (authToken) {
        api.defaults.headers.common.Authorization = `Bearer ${authToken}`;
      }
    }

    return response;
  };
  const updateUser = (partial) => {
    setUser((current) => {
      const next = { ...(current || {}), ...partial };
      localStorage.setItem('auth_user', JSON.stringify(next));
      return next;
    });
  };

  const forgotPassword = async (data) => api.post('/forgot-password', { email: normalizeEmail(data.email) });
  const verifyOtp = async (data) => api.post('/verify-otp', { ...data, email: normalizeEmail(data.email) });
  const resendOtp = async (data) => api.post('/resend-otp', { email: normalizeEmail(data.email) });
  const resetPassword = async (data) => api.post('/reset-password', { ...data, email: normalizeEmail(data.email) });
  const resendVerificationEmail = async () => api.post('/email/verification-notification');

  const logout = async () => {
    try {
      await api.post('/logout');
    } catch (error) {
      // Even if the server call fails (expired token, network), the local
      // session must still be cleared so the user is logged out client-side.
      console.error('Logout request failed', error);
    } finally {
      setUser(null);
      setRole(null);
      setToken(null);
      localStorage.removeItem('auth_user');
      localStorage.removeItem('auth_role');
      localStorage.removeItem('auth_token');
      delete api.defaults.headers.common.Authorization;
    }
  };

  // Every consumer of useAuth() re-renders whenever this value is a new
  // object reference — memoizing it means a re-render here only propagates
  // when something in it actually changed, not on every AuthProvider render.
  const value = useMemo(
    () => ({ user, role, token, loading, login, register, updateUser, forgotPassword, verifyOtp, resendOtp, resetPassword, resendVerificationEmail, logout }),
    [user, role, token, loading]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
