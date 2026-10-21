import { expect, test, type Page } from '@playwright/test';

// The lesson page splits into two panes: instructions on the left, the
// challenge on the right, with a draggable seam between them.

/** Read the rendered width of the primary (instructions) pane, in pixels. */
async function primaryWidth(page: Page): Promise<number> {
  return page.evaluate(() => {
    const separator = document.querySelector('[role="separator"]');
    if (!separator) throw new Error('no separator on the page');
    const container = separator.closest('.split-view');
    if (!container) throw new Error('separator is not inside a .split-view');
    return Math.round(container.children[0].getBoundingClientRect().width);
  });
}

/** The three grid tracks of the split, as computed by the browser. */
async function gridTracks(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const separator = document.querySelector('[role="separator"]');
    const container = separator!.closest('.split-view')!;
    return getComputedStyle(container).gridTemplateColumns.split(' ');
  });
}

test.beforeEach(async ({ page }) => {
  // Clear the remembered pane width once, on a throwaway page. An init
  // script would re-run on every navigation and wipe the width the
  // "survives a reload" test is trying to prove.
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
});

test('a lesson with a playground renders a two-pane split', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const separator = page.getByRole('separator');
  await expect(separator).toBeVisible();

  // instructions on the left, challenge on the right
  await expect(page.getByRole('heading', { name: 'Basic Movement' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Challenge' })).toBeVisible();

  // the seam is its own track between the two panes
  const tracks = await gridTracks(page);
  expect(tracks).toHaveLength(3);
  expect(Math.round(Number.parseFloat(tracks[1]))).toBe(8);
});

test('a lesson without a playground stays a single column and keeps its nav cards', async ({
  page,
}) => {
  await page.goto('/lessons/intro-to-modes');

  await expect(page.getByRole('separator')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /next · ctrl\+j/ })).toBeVisible();
});

test('the back/next cards live in a footer, not in the challenge pane', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  // the challenge pane holds the challenge, nothing else
  const secondary = page.locator('#split-secondary');
  await expect(secondary.getByRole('link', { name: /ctrl\+[jk]/ })).toHaveCount(0);

  // the cards are in the page footer instead
  const footer = page.locator('main > footer');
  await expect(footer.getByRole('link', { name: /back · ctrl\+k/ })).toBeVisible();
  await expect(footer.getByRole('link', { name: /next · ctrl\+j/ })).toBeVisible();
});

test('the collapse toggle never covers the challenge heading', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const overlaps = async (): Promise<boolean> =>
    page.evaluate(() => {
      const toggle = Array.from(document.querySelectorAll('button')).find((b) =>
        /instructions/.test(b.getAttribute('aria-label') ?? ''),
      )!;
      const heading = Array.from(document.querySelectorAll('h2')).find(
        (h) => h.textContent?.trim() === 'Challenge',
      )!;
      const a = toggle.getBoundingClientRect();
      const b = heading.getBoundingClientRect();
      return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    });

  expect(await overlaps()).toBe(false);

  await page.getByRole('button', { name: 'Hide instructions' }).click();
  await expect(page.locator('#split-primary')).toHaveCSS('opacity', '0');

  expect(await overlaps()).toBe(false);
});

test('the footer sits in the same place on every lesson', async ({ page }) => {
  const footerTop = async (): Promise<number> => {
    const box = await page.locator('main > footer').boundingBox();
    return Math.round(box!.y + box!.height);
  };

  await page.goto('/lessons/basic-movement');
  const withChallenge = await footerTop();

  await page.goto('/lessons/intro-to-modes');
  const withoutChallenge = await footerTop();

  expect(withChallenge).toBe(withoutChallenge);
});

test('the footer never covers the panes', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const footerBox = (await page.locator('main > footer').boundingBox())!;

  // the panes stop short of the footer's top edge
  for (const id of ['#split-primary', '#split-secondary']) {
    const pane = await page.locator(id).boundingBox();
    expect(pane!.y + pane!.height).toBeLessThanOrEqual(footerBox.y + 1);
  }
});

test('the back/next cards navigate', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  await page
    .locator('main > footer')
    .getByRole('link', { name: /next · ctrl\+j/ })
    .click();
  await expect(page).toHaveURL(/\/lessons\//);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .locator('main > footer')
    .getByRole('link', { name: /back · ctrl\+k/ })
    .click();
  await expect(page).toHaveURL(/\/lessons\/basic-movement$/);
});

test('dragging the seam resizes the instructions pane', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const before = await primaryWidth(page);
  const box = (await page.getByRole('separator').boundingBox())!;

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();

  const after = await primaryWidth(page);
  expect(after).toBeGreaterThan(before);
  expect(Math.abs(after - before - 120)).toBeLessThanOrEqual(4);
});

test('the pane width survives a reload', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const box = (await page.getByRole('separator').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();

  const dragged = await primaryWidth(page);
  expect(await page.evaluate(() => window.localStorage.getItem('lesson-sidebar-width'))).toBe(
    String(dragged),
  );

  await page.reload();
  await expect(page.getByRole('separator')).toBeVisible();
  expect(await primaryWidth(page)).toBe(dragged);
});

test('the seam is operable from the keyboard', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const separator = page.getByRole('separator');
  await separator.focus();

  const before = await primaryWidth(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await primaryWidth(page)).toBe(before + 32);

  await page.keyboard.press('ArrowLeft');
  expect(await primaryWidth(page)).toBe(before + 16);
});

test('the seam clamps to the allowed band', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const separator = page.getByRole('separator');
  await separator.focus();

  await page.keyboard.press('End');
  const max = await primaryWidth(page);
  expect(max).toBeLessThanOrEqual(720);

  await page.keyboard.press('Home');
  const min = await primaryWidth(page);
  expect(min).toBeGreaterThanOrEqual(280);
});

test('the instructions pane can be collapsed and restored', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const primary = page.locator('#split-primary');
  await expect(primary).toBeVisible();

  await page.getByRole('button', { name: 'Hide instructions' }).click();
  await expect(primary).toHaveCSS('opacity', '0');
  expect(await primaryWidth(page)).toBe(0);

  await page.getByRole('button', { name: 'Show instructions' }).click();
  await expect(primary).toHaveCSS('opacity', '1');
  expect(await primaryWidth(page)).toBeGreaterThan(0);
});

test('the collapse toggle does not swallow a drag that starts on the seam', async ({ page }) => {
  await page.goto('/lessons/basic-movement');

  const box = (await page.getByRole('separator').boundingBox())!;
  const before = await primaryWidth(page);

  // grab the middle of the seam, well clear of the toggle at the top
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();

  expect(await primaryWidth(page)).toBeGreaterThan(before);
});

test('the lesson pages load without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  for (const path of [
    '/',
    '/lessons/intro-to-modes',
    '/lessons/basic-movement',
    '/practice',
    '/stats',
    '/settings',
  ]) {
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
  }

  expect(errors).toEqual([]);
});
