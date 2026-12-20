import axios from 'axios';
import Cookies from 'js-cookie';

const LOOPBACK_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/.*)?$/i;

export const getApiBaseUrl = () => {
  const configured = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/$/, '');

  // On remote/VPN/HTTPS origins (e.g. https://hrportal.fsmpc.com), never leak a loopback or
  // insecure HTTP API URL into client requests — route via same-origin /api/v1 on port 443.
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    const isLocalBrowser = host === 'localhost' || host === '127.0.0.1' || host === '::1';

    if (configured) {
      const isLoopbackTarget = LOOPBACK_URL_RE.test(configured);
      const isMixedContent = window.location.protocol === 'https:' && /^http:\/\//i.test(configured);
      if ((!isLoopbackTarget || isLocalBrowser) && !isMixedContent) {
        return configured;
      }
    }
    return '/api/v1';
  }

  return configured && !LOOPBACK_URL_RE.test(configured) ? configured : '/api/v1';
};

export const getBackendOrigin = () => {
  return getApiBaseUrl().replace(/\/api(\/v\d+)?\/?$/i, '').replace(/\/$/, '');
};

// Create an Axios instance
const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // Allows cross-origin cookie handling
});

// Intercept outgoing requests
api.interceptors.request.use((config) => {
  if (!config.baseURL || config.baseURL === api.defaults.baseURL) {
    config.baseURL = getApiBaseUrl();
  }
  const token = Cookies.get('stip_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers?.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
    }
  }
  return config;
});

// Intercept incoming responses to handle expired sessions
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handling 401 Unauthorized errors
    if (error.response?.status === 401) {
      Cookies.remove('stip_token');
      Cookies.remove('stip_user');
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export default api;