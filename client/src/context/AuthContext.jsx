import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo } from 'react';
import * as authApi from '../api/auth.js';
import { setUnauthorizedHandler } from '../api/client.js';
import { useToast } from '../components/Toasts.jsx';

const AuthContext = createContext(null);

/** The signed-in user lives in React Query under this key: a user object, or null when signed out. */
export const CURRENT_USER_KEY = ['auth', 'me'];

const isAuthQuery = (query) => query.queryKey[0] === CURRENT_USER_KEY[0];

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const me = useQuery({
    queryKey: CURRENT_USER_KEY,
    queryFn: ({ signal }) => authApi.fetchCurrentUser({ signal }),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  /** Forget everything cached for the previous user, then record who is signed in now (or nobody). */
  const setSignedInUser = useCallback(
    (user) => {
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      queryClient.removeQueries({ predicate: (query) => !isAuthQuery(query) });
    },
    [queryClient],
  );

  // A 401 from any data request means the session ended (expired, or logged out in another tab).
  useEffect(
    () =>
      setUnauthorizedHandler((error) => {
        if (!queryClient.getQueryData(CURRENT_USER_KEY)) return;
        setSignedInUser(null);
        toast.info(error.message);
      }),
    [queryClient, setSignedInUser, toast],
  );

  const login = useCallback(
    async (credentials) => {
      const user = await authApi.login(credentials);
      setSignedInUser(user);
      return user;
    },
    [setSignedInUser],
  );

  const register = useCallback(
    async (details) => {
      const user = await authApi.register(details);
      setSignedInUser(user);
      return user;
    },
    [setSignedInUser],
  );

  const logout = useCallback(async () => {
    await authApi.logout();
    setSignedInUser(null);
  }, [setSignedInUser]);

  const { refetch } = me;
  const value = useMemo(
    () => ({
      user: me.data ?? null,
      // 'loading' until /auth/me answers; 'error' if it could not be asked (e.g. the API is down).
      status: me.isPending ? 'loading' : me.isError ? 'error' : 'ready',
      error: me.error,
      retry: refetch,
      login,
      register,
      logout,
    }),
    [me.data, me.isPending, me.isError, me.error, refetch, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
