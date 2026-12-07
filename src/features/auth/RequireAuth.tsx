import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorState, LoadingState } from '@/shared/ui/states';
import { useAuth } from './authContext';

export interface LoginRedirectState {
  from?: string;
  reason?: 'expired';
}

/**
 * Guards console routes. Children (and therefore all protected queries) mount only after the
 * session check has succeeded, so no console data is requested for signed-out visitors.
 */
export function RequireAuth() {
  const { status, endReason, checkError, retryCheck } = useAuth();
  const location = useLocation();

  if (status === 'checking') {
    return (
      <main className="narrow">
        <LoadingState label="Checking your session…" />
      </main>
    );
  }
  if (status === 'error') {
    return (
      <main className="narrow">
        <ErrorState error={checkError} title="Could not check your session" onRetry={retryCheck} />
      </main>
    );
  }
  if (status === 'unauthenticated') {
    const state: LoginRedirectState =
      endReason === 'signed-out' ? {} : { from: `${location.pathname}${location.search}`, ...(endReason === 'expired' ? { reason: 'expired' as const } : {}) };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Outlet />;
}
