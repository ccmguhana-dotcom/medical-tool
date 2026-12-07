import { rmSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The MSW service worker script is a development tool. Never ship it in a production build. */
function stripMockWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'strip-msw-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      rmSync(`${outDir}/mockServiceWorker.js`, { force: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), stripMockWorker()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    env: {
      VITE_API_MODE: 'mock',
      VITE_API_BASE_URL: 'http://localhost:3000/api',
      VITE_MOCK_TODAY: '2026-12-05',
      VITE_MOCK_LATENCY_MS: '0',
    },
    testTimeout: 15000,
  },
});
