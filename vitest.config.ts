import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    coverage: {
      provider: 'istanbul',
      reporter: ['text', 'html'],
    },
    // Split Node and Browser tests into projects
    projects: [
      {
        plugins: [tsconfigPaths(), react()],
        test: {
          include: ['tests/**/*.test.ts'],
          exclude: ['dist/**', 'node_modules/**', 'tests/components/**'],
          name: 'unit',
          environment: 'node',
          env: {
            PLAYWRIGHT_WS: 'ws://localhost:3002/',
            OLLAMA_BASE_URL: 'http://localhost:11434',
            LOG_LEVEL: 'silent',
            OLLAMA_CONTEXT_LENGTH: '32768',
            CHUNK_SIZE_PERCENTAGE: '0.5',
            MAX_CHUNK_SIZE: '16384',
          },
        },
      },
      {
        plugins: [tsconfigPaths(), react()],
        test: {
          include: ['tests/components/**/*.{test,spec}.tsx', 'tests/**/*.browser.{test,spec}.tsx'],
          name: 'browser',
          browser: {
            enabled: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
            headless: true,
          },
        },
      },
    ],
  },
});
