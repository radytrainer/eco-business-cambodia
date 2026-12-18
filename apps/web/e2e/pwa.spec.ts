import { expect, test } from '@playwright/test';

test('the site is installable: manifest, icons, worker and offline page are served', async ({ page, request }) => {
  await page.goto('/km');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ start_url: '/', scope: '/', display: 'standalone' });
  for (const { src, sizes } of manifest.icons as { src: string; sizes: string }[]) {
    const png = await (await request.get(src)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveCount(1);
  const sw = await request.get('/sw.js');
  expect(sw.headers()['content-type']).toContain('javascript');
  expect(sw.headers()['cache-control']).toContain('no-cache');
  expect((await request.get('/offline.html')).ok()).toBe(true);
});

test('offline: visited pages open, unvisited ones show the offline page, sign-in is never saved', async ({ page, context }) => {
  await page.goto('/en/about');
  await page.waitForLoadState('networkidle');
  // Development removes the worker on purpose: run this against a production build (E2E_BASE_URL).
  test.skip(!(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()))), 'no service worker in development');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const saved = (path: string) => page.evaluate((p) => caches.match(p, { ignoreVary: true }).then((r) => !!r), path);
  for (const path of ['/en/about', '/en', '/en/login']) {
    await page.goto(path);
    if (path !== '/en/login') await expect.poll(() => saved(path)).toBe(true);
  }
  expect(await saved('/en/login')).toBe(false);
  await context.setOffline(true);
  await page.goto('/en/about');
  await expect(page.locator('h1').first()).not.toHaveText('You are offline');
  await page.goto('/');
  await expect(page).toHaveURL(/\/en$/);
  await page.goto('/en/contact');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await page.goto('/km/contact');
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
});
