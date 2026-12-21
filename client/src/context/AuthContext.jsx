import { createContext, useContext, useEffect, useState } from 'react';
import { api, clearAuthToken, getAuthToken, setAuthToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [authReady, setAuthReady] = useState(() => !getAuthToken());

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthReady(true);
      return;
    }
    let active = true;
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (active && data?.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        if (active) {
          clearAuthToken();
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setAuthReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function login(email, password) {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      setAuthToken(data.token);
      setUser(data.user);
      setAuthReady(true);
      return data.user;
    } finally {
      setLoading(false);
    }
  }

  async function register({ name, email, phone, password }) {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', { name, email, phone, password });
      setAuthToken(data.token);
      setUser(data.user);
      setAuthReady(true);
      return data.user;
    } finally {
      setLoading(false);
    }
  }

  async function updateProfile({ name, phone }) {
    const { data } = await api.patch('/auth/profile', { name, phone });
    setUser(data.user);
    return data.user;
  }

  async function changePassword({ currentPassword, newPassword }) {
    const { data } = await api.patch('/auth/password', { currentPassword, newPassword });
    return data;
  }

  function logout() {
    clearAuthToken();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authReady,
        login,
        register,
        updateProfile,
        changePassword,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
