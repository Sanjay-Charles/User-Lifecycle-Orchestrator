import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'ulo_access_token';

export const tokenStorage = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY)
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      tokenStorage.clear();
      window.dispatchEvent(new CustomEvent('ulo:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'An unexpected error occurred') {
  return (
    err?.response?.data?.error?.message ||
    err?.message ||
    fallback
  );
}

export const authApi = {
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data),
  logout: () => apiClient.post('/auth/logout').then((r) => r.data),
  changePassword: (payload) => apiClient.post('/auth/change-password', payload).then((r) => r.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data)
};

export const usersApi = {
  list: (params) => apiClient.get('/users', { params }).then((r) => r.data),
  create: (payload) => apiClient.post('/users', payload).then((r) => r.data),
  getById: (id) => apiClient.get(`/users/${id}`).then((r) => r.data),
  update: (id, payload) => apiClient.put(`/users/${id}`, payload).then((r) => r.data),
  updateStatus: (id, payload) => apiClient.patch(`/users/${id}/status`, payload).then((r) => r.data),
  history: (id) => apiClient.get(`/users/${id}/history`).then((r) => r.data),
  assignRole: (id, payload) => apiClient.post(`/users/${id}/roles`, payload).then((r) => r.data),
  removeRole: (id, roleId) => apiClient.delete(`/users/${id}/roles/${roleId}`).then((r) => r.data)
};

export const rolesApi = {
  list: (params) => apiClient.get('/roles', { params }).then((r) => r.data),
  create: (payload) => apiClient.post('/roles', payload).then((r) => r.data),
  update: (id, payload) => apiClient.put(`/roles/${id}`, payload).then((r) => r.data),
  listPermissions: (params) => apiClient.get('/permissions', { params }).then((r) => r.data),
  setPermissions: (id, payload) =>
    apiClient.post(`/roles/${id}/permissions`, payload).then((r) => r.data)
};

export const lifecycleApi = {
  onboard: (payload) => apiClient.post('/lifecycle/onboard', payload).then((r) => r.data),
  previewRoleChange: (params) =>
    apiClient.get('/lifecycle/modify-role/preview', { params }).then((r) => r.data),
  modifyRole: (payload) => apiClient.post('/lifecycle/modify-role', payload).then((r) => r.data),
  offboard: (payload) => apiClient.post('/lifecycle/offboard', payload).then((r) => r.data)
};

export const securityApi = {
  listAlerts: (params) => apiClient.get('/security/alerts', { params }).then((r) => r.data),
  updateAlert: (id, payload) =>
    apiClient.patch(`/security/alerts/${id}`, payload).then((r) => r.data),
  listEvents: (params) => apiClient.get('/security/events', { params }).then((r) => r.data),
  runDormantScan: () => apiClient.post('/security/dormant-scan').then((r) => r.data)
};

export const auditApi = {
  list: (params) => apiClient.get('/audit-logs', { params }).then((r) => r.data)
};

export const dashboardApi = {
  stats: () => apiClient.get('/dashboard/stats').then((r) => r.data),
  recentActivity: (params) =>
    apiClient.get('/dashboard/recent-activity', { params }).then((r) => r.data)
};

export const reportsApi = {
  fetchJson: (type) => apiClient.get(`/reports/${type}`, { params: { format: 'json' } }).then((r) => r.data),
  downloadCsv: async (type, filename) => {
    const response = await apiClient.get(`/reports/${type}`, {
      params: { format: 'csv' },
      responseType: 'blob'
    });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename || `ulo-${type}-report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }
};
