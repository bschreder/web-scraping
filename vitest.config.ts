import { fileURLToPath } from 'node:url';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['dist/**', 'node_modules/**'],
    environment: 'node',
    reporters: 'default',
    coverage: {
      reporter: ['text', 'html'],
    },
    env: {
      PLAYWRIGHT_WS: 'ws://localhost:3002/',
      OLLAMA_BASE_URL: 'http://localhost:11434',
      LOG_LEVEL: 'silent',
    },
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
