// The page around the storm: what link previews and phones read, the skip link, the 404 page and the way to the other apps.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.beforeEach(({ page }) => page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()));

test('the head has its address, colour, icons and a described share picture', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const meta = (n: string) => page.locator(`meta[name="${n}"], meta[property="${n}"]`).getAttribute('content');
  expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe('https://riddlestorm.julietous.workers.dev/');
  expect(await meta('theme-color')).toBe('#070a12');
  expect((await meta('description'))!.length).toBeGreaterThan(70);
  expect((await meta('description'))!.length).toBeLessThanOrEqual(200);
  expect(await meta('og:image:alt')).toContain('Riddlestorm');
  for (const [rel, type] of [['icon', 'image/svg+xml'], ['apple-touch-icon', 'image/png']]) {
    const r = await page.request.get(new URL((await page.locator(`link[rel=${rel}]`).getAttribute('href'))!, page.url()).href);
    expect(r.status()).toBe(200);
    expect(r.headers()['content-type']).toContain(type);
  }
});

test('an unknown address answers 404 with a page of its own that leads back @mobile', async ({ page }) => {
  const r = await page.goto('/no/such-page');
  expect(r!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await page.getByRole('link', { name: 'Back to the storm' }).click();
  await expect(page).toHaveTitle(/^Riddlestorm: /);
});

test('Cloudflare is told to send the 404 page and the safety headers', () => {
  expect(readFileSync('wrangler.jsonc', 'utf8')).toContain('"not_found_handling": "404-page"');
  const headers = readFileSync('site/_headers', 'utf8');
  expect(headers).toContain('X-Content-Type-Options: nosniff');
  expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin');
});

test('the first Tab offers a way past the menu, straight to the storm', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loader')).toHaveCount(0, { timeout: 8_000 });
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to the storm' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
});

test('More apps ends the page, easy to tap, and axe finds nothing, best practices included @mobile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loader')).toHaveCount(0, { timeout: 8_000 });
  const more = page.locator('footer').getByRole('link', { name: 'More apps' });
  await expect(more).toHaveAttribute('href', 'https://apps.julietous.workers.dev/');
  expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([]);
});
