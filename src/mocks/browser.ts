/** DEVELOPMENT MOCK ONLY. Imported dynamically from main.tsx when VITE_API_MODE=mock on the dev server. */
import { setupWorker } from 'msw/browser';
import { getEnv } from '@/app/env';
import { resetMockData, setMockScenario } from './data';
import { setMockToday } from './clock';
import { createHandlers, failNextRequest } from './handlers';
import { endMockSession } from './session';

declare global {
  interface Window {
    __mockConsole?: Record<string, unknown>;
  }
}

export async function startMockApi(): Promise<void> {
  const base = getEnv().apiBaseUrl;
  const worker = setupWorker(...createHandlers());
  await worker.start({
    quiet: true,
    onUnhandledFrame({ frame, defaults }) {
      // An /api request with no handler is a bug in the mock: surface it. Vite assets pass through.
      const request = (frame.data as { request?: Request } | undefined)?.request;
      if (request && new URL(request.url, location.origin).pathname.startsWith(new URL(base, location.origin).pathname)) defaults.error();
    },
  });

  window.__mockConsole = {
    /** Simulate session expiry: the next protected request (or window refocus) will see 401. */
    expireSession: () => endMockSession(),
    /** Restore the in-memory mock data to its starting state. */
    reset: () => resetMockData(),
    /** e.g. __mockConsole.setToday('2027-01-10'); pass null to go back to the real date. */
    setToday: (date: string | null) => setMockToday(date),
    /** e.g. __mockConsole.failNext(500, 'clinics') or failNext(403) */
    failNext: (status: number | null, route?: 'clinics' | 'clinic' | 'plans') => failNextRequest(status, route ?? null),
    /** __mockConsole.scenario('empty') shows the "No clinics yet" state. */
    scenario: (name: 'default' | 'empty') => setMockScenario(name),
  };
  console.warn('[mock] Development mock API is active. Data is fictional. See window.__mockConsole.');
}
