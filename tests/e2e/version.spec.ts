import { expect, test } from '@playwright/test';

// The footer shows the version/tag of the running build, baked in at build
// time by vite.config.ts, so it's possible to tell which build is deployed
// (the Docker image is always tagged `dev` and overwritten on every push).
// The same value is written to version.json at build time and served at
// /version (nginx) / /version.json (all servers), so the deployed build can
// be identified without a browser.

// One of: a release tag (v1.2.3, v1.2.3-5-gabc1234), the short commit SHA
// (6c8e721, 6c8e721-dirty), or the package.json version as a fallback.
// Deliberately rejects 'unknown' and empty output.
const VERSION_PATTERN = /^(v?\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?|[0-9a-f]{7,40}(-dirty)?)$/;

test('the footer shows the running build version', async ({ page }) => {
  await page.goto('/');

  const version = page.getByTestId('app-version');
  await expect(version).toBeVisible();
  await expect(version).toHaveText(VERSION_PATTERN);
});

test('GET /version.json returns the same identifier as the UI footer', async ({
  page,
  request,
}) => {
  const res = await request.get('/version.json');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/json');

  const body = (await res.json()) as { version: string };
  expect(body.version).toMatch(VERSION_PATTERN);

  // endpoint and footer come from the same build-time value — assert they
  // agree, so they can never silently diverge.
  await page.goto('/');
  await expect(page.getByTestId('app-version')).toHaveText(body.version);
});
