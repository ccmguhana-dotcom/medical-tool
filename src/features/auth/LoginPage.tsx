import { zodResolver } from '@hookform/resolvers/zod';
import { PasswordInput, TextInput } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router';
import { getEnv } from '@/app/env';
import { isApiError } from '@/shared/api/errors';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button } from '@/shared/ui/Button';
import { MockBanner } from '@/shared/ui/MockBanner';
import { LoadingState } from '@/shared/ui/states';
import { useAuth } from './authContext';
import { safeRedirectTarget } from './redirect';
import type { LoginRedirectState } from './RequireAuth';
import { loginSchema, type LoginValues } from './schemas';

function loginErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.kind === 'unauthenticated' || error.code === 'INVALID_CREDENTIALS') return 'Email or password is incorrect.';
    if (error.kind === 'network') return 'Cannot reach the server. Check your connection and try again.';
    if (error.kind === 'forbidden') return 'This account is not allowed to use the Platform Console.';
    if (error.kind === 'server') return 'Sign-in is unavailable because of a server problem. Try again in a moment.';
  }
  return 'Sign-in failed. Please try again.';
}

export function LoginPage() {
  usePageTitle('Sign in');
  const { status, login } = useAuth();
  const location = useLocation();
  const redirect = (location.state ?? {}) as LoginRedirectState;
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onSubmit',
  });
  const mutation = useMutation({ mutationFn: login });

  if (status === 'checking') {
    return (
      <main className="narrow">
        <LoadingState label="Checking your session…" />
      </main>
    );
  }
  if (status === 'authenticated') return <Navigate to={safeRedirectTarget(redirect.from)} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    if (mutation.isPending) return; // duplicate-submit guard
    try {
      await mutation.mutateAsync(values);
      // AuthProvider now reports "authenticated", which redirects above.
    } catch {
      form.setValue('password', '');
    }
  });

  const { errors } = form.formState;
  const isMock = getEnv().apiMode === 'mock';

  return (
    <>
      <MockBanner />
    <main className="narrow">
      <h1>Platform Console sign in</h1>
      <p className="muted">Internal team only. Sign in with your Platform Admin email and password.</p>

      {redirect.reason === 'expired' && (
        <p className="banner-info" role="status">
          Your session has expired. Please sign in again.
        </p>
      )}

      <form onSubmit={onSubmit} noValidate aria-busy={mutation.isPending} className="grid">
        <div className="full">
          <TextInput
            label="Email"
            type="email"
            autoComplete="username"
            inputMode="email"
            disabled={mutation.isPending}
            error={errors.email?.message}
            classNames={{ root: 'field', label: 'field-label', input: 'field-input', error: 'field-error' }}
            {...form.register('email')}
          />
        </div>
        <div className="full">
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            disabled={mutation.isPending}
            error={errors.password?.message}
            visible={showPassword}
            onVisibilityChange={setShowPassword}
            visibilityToggleButtonProps={{ 'aria-label': showPassword ? 'Hide password' : 'Show password' }}
            classNames={{ root: 'field', label: 'field-label', input: 'field-wrap', innerInput: 'field-inner', visibilityToggle: 'field-toggle', error: 'field-error' }}
            {...form.register('password')}
          />
        </div>
        <div className="full">
          {mutation.isError && (
            <p className="error" role="alert">
              {loginErrorMessage(mutation.error)}
            </p>
          )}
          <Button type="submit" block loading={mutation.isPending} disabled={mutation.isPending}>
            {mutation.isPending ? 'Signing in…' : 'Sign in'}
          </Button>
        </div>
      </form>

      {isMock && <p className="note">Development mock: use the fictional credentials from the README. This is a simulation, not real security. Do not enter a real password.</p>}
    </main>
    </>
  );
}
