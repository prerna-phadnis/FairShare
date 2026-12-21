/**
 * A small fetch wrapper for the FairShare API.
 *
 * Every request sends the session cookie and JSON. Every failure becomes an ApiError carrying the
 * server's { error: { message, details } }, so forms can show `message` and put each `details`
 * entry under its field.
 */

const API_BASE = '/api';
const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
const NETWORK_MESSAGE = "Can't reach the server. Check your connection and try again.";

export class ApiError extends Error {
  /**
   * @param {number} status HTTP status, or 0 when the server could not be reached.
   * @param {string} message Safe to show to the user.
   * @param {{ field: string | null, message: string }[]} [details] Field-level problems.
   */
  constructor(status, message, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

let unauthorizedHandler = null;

/**
 * Called with the ApiError whenever a request outside /auth/* gets a 401, i.e. the session ended.
 * (A 401 from /auth/login is a wrong password and /auth/me is how "not signed in" is detected,
 * so those must not sign anyone out.) Returns a function that removes the handler.
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

async function readJson(response) {
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} path Path under /api, e.g. "/groups".
 * @param {{ method?: string, body?: unknown, signal?: AbortSignal }} [options]
 * @returns {Promise<any>} The parsed JSON body, or null for an empty response (204).
 */
export async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const init = { method, headers, credentials: 'include', signal };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch (error) {
    // A cancelled request (e.g. React Query dropping a stale query) is not a failure to report.
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(0, NETWORK_MESSAGE);
  }

  const data = response.status === 204 ? null : await readJson(response);
  if (response.ok) return data;

  const error = new ApiError(
    response.status,
    data?.error?.message || GENERIC_MESSAGE,
    Array.isArray(data?.error?.details) ? data.error.details : [],
  );
  if (response.status === 401 && !path.startsWith('/auth/')) unauthorizedHandler?.(error);
  throw error;
}

export const api = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
};
