import { api, ApiError } from './client.js';

/** The signed-in user, or null when there is no valid session. */
export async function fetchCurrentUser({ signal } = {}) {
  try {
    const { user } = await api.get('/auth/me', { signal });
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function login({ email, password }) {
  const { user } = await api.post('/auth/login', { email, password });
  return user;
}

export async function register({ name, email, password }) {
  const { user } = await api.post('/auth/register', { name, email, password });
  return user;
}

export function logout() {
  return api.post('/auth/logout');
}
