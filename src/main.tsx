import '@mantine/core/styles.layer.css';
import '@mantine/notifications/styles.layer.css';
import './styles/tokens.css';
import './styles/console.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ConfigError, getEnv } from './app/env';
import { createQueryClient } from './app/queryClient';
import { Providers } from './app/Providers';
import { routes } from './app/routes';

function showConfigError(message: string) {
  const root = document.getElementById('root');
  if (!root) return;
  const box = document.createElement('main');
  box.style.cssText = 'max-width:680px;margin:48px auto;padding:0 24px;font-family:"Times New Roman",serif';
  const h = document.createElement('h1');
  h.textContent = 'Configuration problem';
  const p = document.createElement('p');
  p.textContent = message;
  box.append(h, p);
  root.replaceChildren(box);
}

async function bootstrap() {
  let env;
  try {
    env = getEnv();
  } catch (error) {
    showConfigError(error instanceof ConfigError ? error.message : 'The app could not read its configuration.');
    return;
  }

  // Mock API: development server only. `import.meta.env.DEV` is a build-time constant, so this
  // whole branch (and the mocks/ folder) is removed from production bundles.
  if (import.meta.env.DEV && env.apiMode === 'mock') {
    const { startMockApi } = await import('./mocks/browser');
    await startMockApi();
  }

  const queryClient = createQueryClient();
  const router = createBrowserRouter(routes);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers client={queryClient}>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  );
}

void bootstrap();
