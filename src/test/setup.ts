import '@testing-library/jest-dom/vitest';
import { notifications } from '@mantine/notifications';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { setMockToday } from '@/mocks/clock';
import { resetMockData } from '@/mocks/db';
import { failNextRequest } from '@/mocks/handlers';
import { server } from '@/mocks/server';

// Mantine needs these browser APIs, which jsdom lacks.
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= () => {};

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  cleanup();
  notifications.clean(); // the toast store is global: do not leak toasts into the next test
  server.resetHandlers();
  sessionStorage.clear();
  setMockToday(null);
  resetMockData();
  failNextRequest(null);
});
afterAll(() => server.close());
