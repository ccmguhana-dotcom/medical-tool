import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createQueryClient } from '@/app/queryClient';
import { Providers } from '@/app/Providers';
import { routes } from '@/app/routes';
import { startMockSession } from '@/mocks/session';

export function renderApp(initialPath = '/clinics', options: { signedIn?: boolean } = {}) {
  if (options.signedIn) startMockSession();
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false, staleTime: 0, gcTime: Infinity } });
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
  const utils = render(
    <Providers client={client} testing>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { ...utils, router, client };
}
