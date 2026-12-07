import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setUnauthenticatedHandler } from '@/shared/api/authEvents';
import { queryKeys } from '@/shared/api/queryKeys';
import * as authApi from './api';
import { AuthContext, type AuthContextValue, type AuthStatus, type EndReason } from './authContext';
import type { LoginValues, SessionUser } from './schemas';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [endReason, setEndReason] = useState<EndReason>(null);

  const session = useQuery({
    queryKey: queryKeys.session,
    queryFn: ({ signal }) => authApi.fetchSession(signal),
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  const user = session.data ?? null;

  /** Drop everything that belongs to a signed-in console user, keep only the session entry. */
  const clearProtectedData = useCallback(() => {
    void queryClient.cancelQueries({ predicate: (q) => q.queryKey[0] !== queryKeys.session[0] });
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== queryKeys.session[0] });
  }, [queryClient]);

  const endSession = useCallback(
    (reason: Exclude<EndReason, null>) => {
      setEndReason(reason);
      clearProtectedData();
      queryClient.setQueryData<SessionUser | null>(queryKeys.session, null);
    },
    [clearProtectedData, queryClient],
  );

  // Any protected API call that answers 401 means the session expired.
  const hadUser = useRef(false);
  useEffect(() => {
    setUnauthenticatedHandler(() => {
      if (!queryClient.getQueryData(queryKeys.session)) return;
      hadUser.current = false;
      endSession('expired');
    });
    return () => setUnauthenticatedHandler(null);
  }, [endSession, queryClient]);

  // The focus/stale session re-check can also discover that the session is gone.
  useEffect(() => {
    if (session.isFetching) return;
    if (user) {
      hadUser.current = true;
    } else if (hadUser.current && session.isSuccess) {
      hadUser.current = false;
      endSession('expired');
    }
  }, [user, session.isFetching, session.isSuccess, endSession]);

  const login = useCallback(
    async (values: LoginValues) => {
      const next = await authApi.login(values);
      setEndReason(null);
      hadUser.current = true;
      queryClient.setQueryData(queryKeys.session, next);
      return next;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    await authApi.logout();
    hadUser.current = false;
    endSession('signed-out');
  }, [endSession]);

  const retryCheck = useCallback(() => void session.refetch(), [session]);

  let status: AuthStatus;
  if (user) status = 'authenticated';
  else if (session.isPending) status = 'checking';
  else if (session.isError) status = 'error';
  else status = 'unauthenticated';

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, endReason, checkError: session.error, retryCheck, login, logout }),
    [status, user, endReason, session.error, retryCheck, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
