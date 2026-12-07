export type ApiMode = 'mock' | 'real';

export interface AppEnv {
  apiMode: ApiMode;
  apiBaseUrl: string;
  /** Mock mode only: fixed "today" (YYYY-MM-DD) for the mock API. */
  mockToday: string | null;
  /** Mock mode only: artificial latency in ms. */
  mockLatencyMs: number;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

interface RawEnv {
  DEV?: boolean;
  VITE_API_MODE?: string;
  VITE_API_BASE_URL?: string;
  VITE_MOCK_TODAY?: string;
  VITE_MOCK_LATENCY_MS?: string;
}

/**
 * Reads and validates VITE_* configuration. Fails loudly instead of guessing:
 * - VITE_API_MODE must be set explicitly to "mock" or "real".
 * - "mock" is refused outside the Vite dev server, so a production build can never use mock auth.
 */
export function readEnv(raw: RawEnv): AppEnv {
  const mode = raw.VITE_API_MODE?.trim();
  if (mode !== 'mock' && mode !== 'real') {
    throw new ConfigError(
      'VITE_API_MODE must be set to "mock" or "real". Copy .env.example to .env.local and choose one.',
    );
  }
  if (mode === 'mock' && !raw.DEV) {
    throw new ConfigError(
      'VITE_API_MODE=mock is only allowed on the development server. Production builds must use "real".',
    );
  }

  const apiBaseUrl = (raw.VITE_API_BASE_URL?.trim() || '/api').replace(/\/+$/, '');

  const mockTodayRaw = raw.VITE_MOCK_TODAY?.trim();
  if (mockTodayRaw && !/^\d{4}-\d{2}-\d{2}$/.test(mockTodayRaw)) {
    throw new ConfigError('VITE_MOCK_TODAY must look like 2026-12-05 (YYYY-MM-DD).');
  }
  const latencyRaw = raw.VITE_MOCK_LATENCY_MS?.trim();
  const latency = latencyRaw ? Number(latencyRaw) : 250;
  if (!Number.isFinite(latency) || latency < 0) {
    throw new ConfigError('VITE_MOCK_LATENCY_MS must be a non-negative number.');
  }

  return { apiMode: mode, apiBaseUrl, mockToday: mockTodayRaw || null, mockLatencyMs: latency };
}

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  cached ??= readEnv(import.meta.env);
  return cached;
}
