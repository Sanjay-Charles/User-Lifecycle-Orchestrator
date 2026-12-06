import { createContext, useCallback, useEffect, useState } from 'react';
import { authApi, tokenStorage } from '../services/api';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.get();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await authApi.me();
      setUser(data.user);
      return data.user;
    } catch {
      tokenStorage.clear();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('ulo:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ulo:unauthorized', onUnauthorized);
  }, []);

  const login = async (email, password) => {
    const data = await authApi.login({ email, password });
    tokenStorage.set(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      if (tokenStorage.get()) {
        await authApi.logout();
      }
    } catch {
      // Clear local session regardless of server response
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  };

  const hasPermission = useCallback(
    (perm) => Boolean(user?.permissions?.includes(perm)),
    [user]
  );

  const hasAnyPermission = useCallback(
    (perms) => perms.some((perm) => user?.permissions?.includes(perm)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        refreshUser,
        hasPermission,
        hasAnyPermission
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
