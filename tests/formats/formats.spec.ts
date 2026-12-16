// The storm, the word atlas and a word's mind map fit the most used phones, tablets and desktop screens (see formats.ts).
import { test, expect, type Page } from '@playwright/test';
import { FORMATS, expectFits, watchErrors } from './formats';

async function ready(page: Page) {
  await expect(page.locator('#loader')).toHaveCount(0, { timeout: 8_000 });
  await page.waitForFunction(() => (window as any).RS && (window as any).RS.nodes().length > 0);
}

for (const f of FORMATS) {
  test.describe(f.name, () => {
    test.use(f.use);

    test('storm, word atlas and mind map fit the screen', async ({ page }) => {
      const errors = watchErrors(page);
      await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await ready(page);
      // the storm canvas covers the screen width
      const canvas = (await page.locator('#stormCanvas').boundingBox())!;
      expect(Math.round(canvas.width)).toBeGreaterThanOrEqual(page.viewportSize()!.width - 1);
      await expectFits(page, f.touch, 'storm');

      const word = page.locator('#rankList [data-word="time"]');
      await word.scrollIntoViewIfNeeded();
      await expectFits(page, f.touch, 'word atlas');

      await word.click();
      const drawer = page.locator('#drawer');
      await expect(drawer).toBeVisible();
      await expect(drawer.locator('.mm-hub')).toHaveCount(4);
      await expectFits(page, f.touch, 'word drawer');
      // the linked words are tap targets: bring the bottom of the mind map on screen and check them there
      await drawer.locator('.mm-link').last().scrollIntoViewIfNeeded();
      await expectFits(page, f.touch, 'mind map, linked words');
      expect(errors).toEqual([]);
    });
  });
}
