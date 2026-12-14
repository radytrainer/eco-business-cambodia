import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Quality gates (Phase 8): accessibility (WCAG 2.1 AA, automated part), Content-Security-Policy, the 404
 * page, and the pages changed on 2026-12-14 (calculators, About partners).
 */
const API = process.env.E2E_API_URL ?? 'http://localhost:4000/api/v1';

async function firstBusinessSlug(request: import('@playwright/test').APIRequestContext) {
  const res = await request.get(`${API}/businesses?pageSize=1`);
  return (await res.json()).data[0].slug as string;
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  // Report serious and critical problems with where they are, so a failure is actionable.
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

test.describe('accessibility (axe, WCAG 2.1 AA)', () => {
  const pages = ['/en', '/en/directory', '/en/map', '/en/calculators', '/en/learn', '/en/events', '/en/about', '/en/contact', '/en/login', '/en/register', '/km', '/en/no-such-page'];
  for (const path of pages) {
    test(`no serious violations on ${path}`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      expect(await axe(page)).toEqual([]);
    });
  }
  test('no serious violations on a business page', async ({ page, request }) => {
    await page.goto(`/en/business/${await firstBusinessSlug(request)}`, { waitUntil: 'networkidle' });
    expect(await axe(page)).toEqual([]);
  });
});

test('pages load without Content-Security-Policy violations', async ({ page, request }) => {
  const blocked: string[] = [];
  page.on('console', (m) => { if (/Content.Security.Policy|Refused to/i.test(m.text())) blocked.push(`${page.url()}: ${m.text()}`); });
  for (const path of ['/en', '/en/map', `/en/business/${await firstBusinessSlug(request)}`, '/en/calculators', '/en/learn']) {
    await page.goto(path, { waitUntil: 'networkidle' });
  }
  expect(blocked).toEqual([]);
  const res = await page.request.get('/en');
  expect(res.headers()['content-security-policy']).toContain("object-src 'none'");
  expect(res.headers()['content-security-policy']).toContain("frame-ancestors 'self'");
});

test('unknown pages show the site 404 page, titled and not indexed', async ({ page }) => {
  await page.goto('/en/no-such-page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await expect(page).toHaveTitle(/Page not found/);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
  await expect(page.getByRole('contentinfo')).toBeVisible(); // inside the site layout (footer)
});

test('only the coffee shop and hotel calculators are offered, coffee shop first', async ({ page }) => {
  await page.goto('/en/calculators');
  const res = await page.request.get(`${API}/calculators?locale=en`);
  expect(((await res.json()).data as { slug: string }[]).map((c) => c.slug)).toEqual(['coffee-shop-cups', 'hotel-bottles']);
  expect((await page.request.get('/en/calculators/plastic-bottles')).status()).not.toBe(500);
  await expect(page.getByText('Plastic Bottle', { exact: false })).toHaveCount(0);
});

test('About page shows the partners with square logos; the footer keeps the wide ones', async ({ page }) => {
  await page.goto('/en/about');
  const cards = page.locator('ol').filter({ hasText: 'Impact Hub Phnom Penh' });
  await expect(cards.locator('img[src$="impact-hub-phnom-penh-square.png"]')).toHaveCount(1);
  await expect(cards.locator('img[src$="passerelles-numeriques-square.png"]')).toHaveCount(1);
  const footer = page.locator('section[aria-labelledby="footer-partners"]');
  await expect(footer.locator('img[src$="impact-hub-phnom-penh.png"]')).toHaveCount(1);
});
