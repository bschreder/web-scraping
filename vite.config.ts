import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tsConfigPaths from 'vite-tsconfig-paths';

export default defineConfig(({ mode }) => {
  const isTest = mode === 'test' || !!process.env.VITEST;
  return {
    server: {
      port: 3000,
      // hmr: {
      //   overlay: false, // Disables the server error overlay
      // },
    },
    // Keep test runs minimal to avoid SSR/SPA plugins interfering with Vitest
    plugins: isTest
      ? [tsConfigPaths()]
      : [tsConfigPaths(), tanstackStart(), viteReact(), tailwindcss()],
    // Prevent Vite from trying to prebundle Node-only Playwright deps for the client
    optimizeDeps: {
      exclude: ['playwright-core', 'chromium-bidi'],
    },
    // Ensure SSR build keeps these as externals (resolved at runtime in Node)
    ssr: {
      external: ['playwright-core', 'chromium-bidi'],
    },
    test: {
      environment: 'node',
    },
  };
});
