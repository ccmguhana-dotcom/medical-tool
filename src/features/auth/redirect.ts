/** Only same-app paths are allowed as a post-login target (stops open redirects). */
export function safeRedirectTarget(from: unknown): string {
  if (typeof from !== 'string') return '/clinics';
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/clinics';
  if (from === '/login' || from.startsWith('/login?')) return '/clinics';
  return from;
}
