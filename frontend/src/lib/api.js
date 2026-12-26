import axios from "axios";

const configuredUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");
export const API_URL =
  configuredUrl || (import.meta.env.DEV ? "http://localhost:3000/api" : "/api");
export const SOCKET_URL = API_URL.replace(/\/api$/, "") || undefined;
export const SESSION_EXPIRED = "mingle:session-expired";

export const api = axios.create({ baseURL: API_URL, withCredentials: true });

let refreshing = null;
/** Every caller shares one request, because a refresh token can only be used once. */
export function refreshSession() {
  refreshing ||= api.post("/auth/refresh").finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export const isUnauthorized = (error) => error.response?.status === 401;
/** True when trying again later may help: no connection, or the server is starting. */
export const isTemporary = (error) =>
  !error.response || error.response.status >= 500 || error.response.status === 429;

export const errorMessage = (error, fallback) =>
  error.response?.data?.message ||
  (error.response ? fallback : "Can’t reach the server. Check your connection and try again.");

// Signing in can answer 401 as well, and that does not mean the session expired.
const NEEDS_SESSION = /^\/(messages|auth\/(update-|change-password|logout-all))/;

api.interceptors.response.use(undefined, async (error) => {
  const request = error.config;
  if (!isUnauthorized(error) || !NEEDS_SESSION.test(request?.url) || request.retried) throw error;

  request.retried = true;
  try {
    await refreshSession();
  } catch (refreshError) {
    // Only a clear "no" ends the session. A sleeping server or bad network must not.
    if (isUnauthorized(refreshError)) window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw refreshError;
  }
  return api(request);
});
