import { expect, test } from '@playwright/test';

// Keysmith is a modal editor: it needs a real keyboard. Below the laptop
// breakpoint the app shows a friendly "not supported" notice instead of a
// broken layout.

test('tablet and mobile widths are gated', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/lessons/basic-movement');

  await expect(page.getByText('Tablet & Mobile Not Supported')).toBeVisible();
  await expect(page.getByRole('separator')).toHaveCount(0);
});

test('a laptop width gets the full app', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/lessons/basic-movement');

  await expect(page.getByRole('separator')).toBeVisible();
  await expect(page.getByText('Tablet & Mobile Not Supported')).toHaveCount(0);
});

test('resizing across the breakpoint swaps between the notice and the app', async ({ page }) => {
  await page.goto('/lessons/basic-movement');
  await expect(page.getByRole('separator')).toBeVisible();

  await page.setViewportSize({ width: 900, height: 800 });
  await expect(page.getByText('Tablet & Mobile Not Supported')).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole('separator')).toBeVisible();
});
