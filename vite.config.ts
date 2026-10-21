import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
  },
  test: {
    // Unit tests only — the browser suites live in tests/e2e and run under
    // Playwright (`npm run test:e2e`).
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});

// commit-3: chore: Vite config with React plugin

// commit-3: chore: Vite config with React plugin

// commit-3: chore: Vite config with React plugin

// commit-3: chore: Vite config with React plugin

// c89: chore: migrate from CRA to Vite (released today)
