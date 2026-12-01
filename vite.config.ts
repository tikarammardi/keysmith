import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Version/tag identifying this build, baked into the bundle at build time so
// the UI can show "which version am I running". Resolution order:
//   1. APP_VERSION env — CI passes it as a Docker build arg (the image has no
//      .git, which is docker-ignored, so git can't be consulted in there)
//   2. git describe — building from a checkout: the release tag if one points
//      at this commit, else the short SHA (--dirty flags uncommitted changes)
//   3. the version from package.json — last resort
function resolveVersion(): string {
  const fromEnv = process.env.APP_VERSION?.trim();
  if (fromEnv) return fromEnv;
  try {
    const out = execSync('git describe --tags --always --dirty', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    if (out) return out;
  } catch {
    // no git repo or git unavailable — fall through
  }
  try {
    const pkg = JSON.parse(
      readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'),
    ) as { version?: unknown };
    if (typeof pkg.version === 'string' && pkg.version) return pkg.version;
  } catch {
    // no package.json — fall through
  }
  return 'unknown';
}

// The version is resolved once per build and fed to both consumers, so the
// UI footer and the /version endpoint can never disagree:
//   - __APP_VERSION__ — baked into the JS bundle (rendered in the footer)
//   - version.json — written next to the bundle at build time and served by
//     nginx (prod: /version, /version.json) and the dev server, so a
//     deployed build can be identified without a browser:
//     curl https://keysmith.homelab.lan/version
const appVersion = resolveVersion();
const versionPayload = `${JSON.stringify({ version: appVersion }, null, 2)}\n`;

const versionJsonPlugin: Plugin = {
  name: 'write-version-json',
  writeBundle(outputOptions): void {
    writeFileSync(resolve(outputOptions.dir ?? 'dist', 'version.json'), versionPayload);
  },
  configureServer(server): void {
    // dev has no build step producing dist/ — serve from memory so /version
    // behaves the same as in prod.
    for (const path of ['/version', '/version.json']) {
      server.middlewares.use(path, (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(versionPayload);
      });
    }
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), versionJsonPlugin],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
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
