import { getEnv } from '@/app/env';

/** Always visible in mock mode so nobody mistakes the development mock for a real system. */
export function MockBanner() {
  if (getEnv().apiMode !== 'mock') return null;
  return (
    <div className="demo" role="note">
      <strong>Development mock</strong>
      <span>Fictional data stored in this browser only. No email, WhatsApp message or payment is ever sent.</span>
    </div>
  );
}
