import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { theme } from './theme';

export function Providers({ client, children, testing = false }: { client: QueryClient; children: ReactNode; testing?: boolean }) {
  return (
    <MantineProvider theme={theme} forceColorScheme="light" env={testing ? 'test' : 'default'}>
      <Notifications position="bottom-center" classNames={{ notification: 'toast' }} />
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    </MantineProvider>
  );
}
