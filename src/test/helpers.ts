import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '@/mocks/server';

export const API = 'http://localhost:3000/api';

/** Sets a native date input (user.type is unreliable for <input type="date"> in jsdom). */
export const setDate = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

/** Counts requests of one method + path made through the mock network. */
export function countRequests(method: string, pathEnd: string) {
  const seen: string[] = [];
  const listener = ({ request }: { request: Request }) => {
    if (request.method === method && new URL(request.url).pathname.endsWith(pathEnd)) seen.push(request.url);
  };
  server.events.on('request:start', listener);
  return { count: () => seen.length, stop: () => server.events.removeListener('request:start', listener) };
}

export const user = () => userEvent.setup();

export const dialogNamed = (name: string | RegExp) => screen.findByRole('dialog', { name });
export { within };
