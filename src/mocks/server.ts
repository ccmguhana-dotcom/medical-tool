/** Node (test) entry for the same handlers. Used by Vitest only. */
import { setupServer } from 'msw/node';
import { createHandlers } from './handlers';

export const server = setupServer(...createHandlers());
