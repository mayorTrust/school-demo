import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import api, { setAuthToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const socketRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const connectSocket = useCallback(
    (token) => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      if (!token) return;
      const socketUrl = import.meta.env.DEV
        ? window.location.origin
        : 'https://crestview-academy-api.onrender.com';
      const socket = io(socketUrl, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      socket.on('notification:new', (notif) => {
        setNotifications((prev) => {
          if (prev.some((n) => String(n._id) === String(notif._id))) return prev;
          return [notif, ...prev];
        });
        setUnreadCount((c) => c + 1);
      });
      socketRef.current = socket;
    },
    []
  );

  const applySession = useCallback(
    (data) => {
      if (data?.token) {
        setAuthToken(data.token);
        connectSocket(data.token);
      }
      setUser(data?.user || null);
      setProfile(data?.profile || null);
      if (data?.user) {
        fetchNotifications();
      }
    },
    [connectSocket, fetchNotifications]
  );

  const restoreSession = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      applySession(data);
    } catch {
      setAuthToken(null);
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    restoreSession();
    return () => {
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [restoreSession]);

  const login = async (identifier, password) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    applySession(data);
    return data;
  };

  const registerStudent = async (payload) => {
    const { data } = await api.post('/auth/register-student', payload);
    applySession(data);
    return data;
  };

  const demoLogin = async (role) => {
    const { data } = await api.post('/auth/demo-login', { role });
    applySession(data);
    return data;
  };

  const bootstrapAdmin = async ({ fullName, email, password }) => {
    const { data } = await api.post('/auth/bootstrap-admin', { fullName, email, password });
    applySession(data);
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setAuthToken(null);
    setUser(null);
    setProfile(null);
    setNotifications([]);
    setUnreadCount(0);
  };

  const markNotificationRead = async (id) => {
    await api.put(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (String(n._id) === String(id) ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const markAllRead = async () => {
    await api.put('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        notifications,
        unreadCount,
        login,
        registerStudent,
        demoLogin,
        bootstrapAdmin,
        logout,
        refreshUser: restoreSession,
        fetchNotifications,
        markNotificationRead,
        markAllRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
