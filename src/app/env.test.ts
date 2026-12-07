import { ConfigError, readEnv } from './env';

describe('readEnv', () => {
  it('requires an explicit API mode', () => {
    expect(() => readEnv({ DEV: true })).toThrow(ConfigError);
    expect(() => readEnv({ DEV: true, VITE_API_MODE: 'maybe' })).toThrow(ConfigError);
  });
  it('refuses mock mode outside the dev server', () => {
    expect(() => readEnv({ DEV: false, VITE_API_MODE: 'mock' })).toThrow(/development server/);
  });
  it('accepts real mode in production and mock mode in dev', () => {
    expect(readEnv({ DEV: false, VITE_API_MODE: 'real', VITE_API_BASE_URL: 'https://api.example.test/v1/' }).apiBaseUrl).toBe('https://api.example.test/v1');
    expect(readEnv({ DEV: true, VITE_API_MODE: 'mock' })).toMatchObject({ apiMode: 'mock', apiBaseUrl: '/api', mockToday: null, mockLatencyMs: 250 });
  });
  it('validates the mock date', () => {
    expect(() => readEnv({ DEV: true, VITE_API_MODE: 'mock', VITE_MOCK_TODAY: '5 Dec' })).toThrow(ConfigError);
  });
});
