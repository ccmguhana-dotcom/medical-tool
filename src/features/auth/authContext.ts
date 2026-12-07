import { createContext, useContext } from 'react';
import type { LoginValues, SessionUser } from './schemas';

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'error';
/** Why the user is signed out: they chose to, or the session ended on its own. */
export type EndReason = 'signed-out' | 'expired' | null;

export interface AuthContextValue {
  status: AuthStatus;
  user: SessionUser | null;
  endReason: EndReason;
  /** Set when the session check itself failed (network/server), which is not the same as "signed out". */
  checkError: unknown;
  retryCheck: () => void;
  login: (values: LoginValues) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
