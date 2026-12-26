import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import axiosClient from '../api/axiosClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const res = await axiosClient.get('/auth/me');
      setUser(res.data.data.user);
      setSettings(res.data.data.settings);
    } catch {
      setUser(null);
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (credentials) => {
    const res = await axiosClient.post('/auth/login', credentials);
    setUser(res.data.data.user);
    await refreshMe();
    return res.data.data.user;
  };

  const register = async (payload) => {
    const res = await axiosClient.post('/auth/register', payload);
    return res.data;
  };

  const logout = async () => {
    try {
      await axiosClient.post('/auth/logout');
    } finally {
      setUser(null);
      setSettings(null);
    }
  };

  const isAdmin = user?.role === 'admin';
  const isManager = user?.role === 'manager';
  const isAdminOrManager = isAdmin || isManager;
  const canAccessPayments = isAdmin || (isManager && Boolean(user?.permissions?.canAccessPayments));
  const canApproveLeave = isAdmin || (isManager && Boolean(user?.permissions?.canApproveLeave));

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        isAdmin,
        isManager,
        isAdminOrManager,
        canAccessPayments,
        canApproveLeave,
        login,
        register,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

