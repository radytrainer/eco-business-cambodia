import { expect, test } from '@playwright/test';

const PASSWORD = process.env.SEED_PASSWORD || 'EcoDemo-2026';

test('home page renders hero, stats and the owner attribution @mobile', async ({ page }) => {
  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cambodia');
  // The logos are lazy-loaded at the bottom of a long page: scroll to them first.
  // The original owner's attribution must always be shown, and always first (before partners).
  const logos = page.locator('section[aria-labelledby="footer-partners"] img');
  await logos.first().scrollIntoViewIfNeeded();
  await expect(logos.first()).toBeVisible();
  await expect(logos.first()).toHaveAttribute('alt', /Eco-Business Cambodia/);
});

test('search from the home page lands on filtered directory results', async ({ page }) => {
  await page.goto('/en');
  await page.locator('#hero-q').fill('refill');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/directory\?q=refill/);
  await expect(page.locator('a[href*="/en/business/"]').first()).toBeVisible();
});

test('language switch keeps the page and shows Khmer', async ({ page }) => {
  await page.goto('/en/directory');
  await page.getByRole('group', { name: 'Language' }).first().getByRole('button', { name: /ខ្មែរ|KM/i }).click();
  await expect(page).toHaveURL(/\/km\/directory/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
});

test('business detail has contact actions and structured data', async ({ page, request }) => {
  const api = process.env.E2E_API_URL ?? 'http://localhost:4000/api/v1';
  const res = await request.get(`${api}/businesses?pageSize=1`);
  const slug = (await res.json()).data[0].slug as string;
  await page.goto(`/en/business/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld!)['@type']).toBe('LocalBusiness');
});

test('calculator updates results when inputs change', async ({ page }) => {
  await page.goto('/en/calculators/hotel-bottles');
  const slider = page.locator('input[type="range"]').first();
  await expect(slider).toBeVisible();
  const before = await page.locator('main').innerText();
  await slider.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(async () => page.locator('main').innerText()).not.toBe(before);
});

test('protected pages redirect to login', async ({ page }) => {
  await page.goto('/en/dashboard');
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fdashboard/);
});

test('admin can sign in and see the overview', async ({ page }) => {
  await page.goto('/en/login?next=/admin');
  await page.getByLabel('Email').fill('admin@demo.eco-business.local');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/en\/admin$/);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Published listings')).toBeVisible();
});

test('a normal user cannot open the admin area', async ({ page }) => {
  await page.goto('/en/login?next=/admin');
  await page.getByLabel('Email').fill('user@demo.eco-business.local');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('403')).toBeVisible();
});

test('password reset pages: request a link, and reject an invalid token', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page).toHaveURL(/\/en\/forgot-password$/);
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(/a reset link is on its way/)).toBeVisible();

  await page.goto('/en/reset-password?token=' + 'x'.repeat(43));
  await page.getByLabel('New password', { exact: true }).fill('Passw0rd!123');
  await page.getByLabel('Confirm new password').fill('Passw0rd!123');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByText(/invalid or has expired/)).toBeVisible();
});

test('Eco-Biz Directory menu and group tabs keep business types separate', async ({ page }) => {
  await page.goto('/en');
  await page.getByRole('button', { name: 'Eco-Biz Directory' }).click();
  await page.getByRole('menuitem', { name: /Accommodation/ }).click();
  await expect(page).toHaveURL(/\/en\/directory\?group=accommodation/);
  await expect(page.getByRole('heading', { level: 1, name: 'Accommodation' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accommodation', pressed: true })).toBeVisible();
  // The category filter only offers categories from the chosen group.
  const slot = page.locator('#filters-slot');
  await expect(slot.getByText('Sustainable Accommodation')).toBeVisible();
  await expect(slot.getByText('Recyclers')).toHaveCount(0);
  await page.getByRole('button', { name: 'Food & Drink' }).click();
  await expect(page).toHaveURL(/group=food-drink/);
});

test('business photos open in a full-screen viewer @mobile', async ({ page, request }) => {
  const api = process.env.E2E_API_URL ?? 'http://localhost:4000/api/v1';
  const list = (await (await request.get(`${api}/businesses?pageSize=50`)).json()).data as { slug: string }[];
  let slug: string | undefined;
  for (const b of list) {
    const detail = await (await request.get(`${api}/businesses/${b.slug}`)).json();
    if ((detail.data ?? detail).images.length > 1) { slug = b.slug; break; }
  }
  test.skip(!slug, 'no business with two or more photos');

  await page.goto(`/en/business/${slug}`);
  const second = page.locator('#photos').getByRole('button', { name: /^View photo 2 of/ });
  await second.click();
  const viewer = page.getByRole('dialog');
  await expect(viewer.getByText(/^Photo 2 of/)).toBeAttached();
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.getByText(/^Photo 1 of/)).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(second).toBeFocused();
});
