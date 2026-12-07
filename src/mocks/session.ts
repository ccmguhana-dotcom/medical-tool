/**
 * DEVELOPMENT MOCK ONLY. A SIMULATION OF A SESSION, NOT SECURITY.
 *
 * "Signed in" is a boolean in sessionStorage so a page refresh keeps the mock login.
 * It holds no password, token or credential, and anyone can set it from the browser console.
 * Real authentication will be an HttpOnly cookie issued by the Spring Boot backend (see docs/auth-session-contract.md).
 */
const KEY = 'clinic-console.mock-session';

export const hasMockSession = (): boolean => sessionStorage.getItem(KEY) === '1';
export const startMockSession = (): void => sessionStorage.setItem(KEY, '1');
export const endMockSession = (): void => sessionStorage.removeItem(KEY);
