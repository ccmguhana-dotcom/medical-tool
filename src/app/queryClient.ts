import { QueryClient } from '@tanstack/react-query';
import { isApiError } from '@/shared/api/errors';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          // Never retry answers that retrying cannot change.
          if (isApiError(error) && ['unauthenticated', 'forbidden', 'notFound', 'validation', 'contract'].includes(error.kind)) return false;
          return failureCount < 1;
        },
      },
    },
  });
}
