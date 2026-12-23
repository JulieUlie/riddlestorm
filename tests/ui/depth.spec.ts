// Everything around the storm: lenses, tuning, the observatory, the trial and the forge.
import { test as base, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function open(page: Page, url = '/') {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' }); // short intro, instant scrolling
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loader')).toHaveCount(0, { timeout: 8_000 });
}
const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page); await use(page);
    expect(errors).toEqual([]);
  }
});
const RS = (page: Page, f: string) => page.evaluate(`(() => { const RS = window.RS; return ${f}; })()`) as Promise<any>;

test.describe('Lenses and tuning', () => {
  test('each lens changes the storm and what lightning says @mobile', async ({ app }) => {
    for (const [lens, word, says] of [['Fronts', 'word', /keep each other’s company/], ['Bridges', 'home', /Connects /], ['Tensions', 'word', /against/], ['Origins', 'time', /weight/]] as const) {
      await app.getByRole('button', { name: lens, exact: true }).click();
      await expect(app.getByRole('button', { name: lens, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await app.evaluate(w => (window as any).RS.strike(w), word);
      await expect(app.locator('#strike')).toContainText(says);
    }
    await expect(app.locator('#legend')).toContainText('East Asia');
    // the caption never lies on top of the legend
    const s = (await app.locator('#strike').boundingBox())!, l = (await app.locator('#legend').boundingBox())!;
    expect(s.y + s.height <= l.y || s.x + s.width <= l.x).toBe(true);
  });

  test('a filter changes every part of the page, and the link brings it back', async ({ app }) => {
    await app.locator('#tuneOpen').click();
    expect(await app.locator('#tune').evaluate(el => el.scrollWidth - el.clientWidth), 'the panel fits its own width').toBe(0);
    await app.locator('#fRegion').selectOption('eastasia');
    await expect(app.locator('#tuneCount')).toContainText(/^41 of 345 texts/);
    expect(app.url()).toContain('region=eastasia');
    const frags = await RS(app, 'RS.frags().length');
    expect(frags).toBe(41);
    await expect(app.locator('#ranking .state-line')).toContainText('East Asia');
    await expect(app.locator('#rankList .up, #rankList .down').first()).toBeAttached();
    await open(app, app.url());
    await expect(app.locator('#observatory .state-line')).toContainText('East Asia (41 texts)');
    await app.locator('#observatory [data-reset]').click();
    await expect(app.locator('#atlasCount')).toHaveText('80 words');
    expect(app.url()).not.toContain('region');
  });

  test('a combination without texts says so instead of breaking', async ({ app }) => {
    await app.locator('#tuneOpen').click();
    await app.locator('#fRegion').selectOption('oceania'); await app.locator('#fEra').selectOption('medieval');
    await expect(app.locator('#tuneCount')).toContainText('No text fits');
    await app.keyboard.press('Escape');
    for (const t of ['threads', 'fronts', 'tensions', 'echoes', 'origins']) { await app.locator('#tab-' + t).click(); await expect(app.locator(`#p-${t} .empty`)).toBeVisible(); }
  });

  test('nonsense in the link is ignored', async ({ page }) => {
    await open(page, '/?lens=constructor&region=__proto__&era=%3Cb%3E&w.uses=-5&w.cultures=abc&w.links=99');
    expect(await RS(page, 'JSON.stringify(RS.state)')).toBe('{"lens":"weight","region":"","era":"","kind":"","device":"","weights":{"uses":1,"cultures":2,"links":2,"bridge":0}}');
  });

  test('the formula sliders re-rank the atlas', async ({ app }) => {
    await app.locator('#ranking [data-tune]').click();
    await app.locator('[data-weight=bridge]').fill('2');
    for (const w of ['uses', 'cultures', 'links']) await app.locator(`[data-weight=${w}]`).fill('0');
    await expect(app.locator('#rankList .r-score').first()).toHaveText('100');
    await expect.poll(() => RS(app, 'RS.model.stats[RS.model.ranked[0]].bridge')).toBe(1);
    await app.keyboard.press('Escape');
    await expect(app.locator('#tune')).toBeHidden();
  });
});

test.describe('Observatory', () => {
  test('threads: every step shows its text, and the storm lights the thread', async ({ app }) => {
    await app.locator('#threadA').selectOption('time'); await app.locator('#threadB').selectOption('snake');
    const first = app.locator('.thread').first();
    expect(await first.locator('.w').count()).toBe(await first.locator('.t').count() + 1);
    await expect(first.locator('.w').first()).toContainText('Time'); await expect(first.locator('.w').last()).toContainText('Snake');
    await first.locator('[data-strike]').click();
    await expect(app.locator('#strike')).toContainText('A thread through the storm');
  });

  test('tabs work with the arrow keys', async ({ app }) => {
    await app.locator('#tab-threads').focus();
    await app.keyboard.press('ArrowRight');
    await expect(app.locator('#tab-fronts')).toBeFocused(); await expect(app.locator('#p-fronts')).toBeVisible(); await expect(app.locator('#p-threads')).toBeHidden();
    await app.keyboard.press('End'); await expect(app.locator('#p-origins')).toBeVisible();
  });

  test('tensions and echoes open to the texts behind them', async ({ app }) => {
    await app.locator('#tab-tensions').click();
    await app.locator('.tension summary').first().click();
    await expect(app.locator('.tension[open] .sample')).toHaveCount(11); // word and silence
    await app.locator('#tab-echoes').click();
    const drop = app.locator('.echo', { hasText: 'Drop by drop' }).first();
    await drop.locator('summary').click(); await expect(drop.locator('.sample')).toHaveCount(7);
  });

  test('origins never compares a place with itself', async ({ app }) => {
    await app.locator('#tab-origins').click();
    await app.locator('#originA').selectOption('region:north');
    await expect(app.locator('#originB')).toHaveValue('region:africa');
  });

  test('every view passes axe and stays inside the screen @mobile', async ({ app }) => {
    for (const t of ['threads', 'fronts', 'tensions', 'echoes', 'origins']) {
      await app.locator('#tab-' + t).click();
      const r = await new AxeBuilder({ page: app }).include('#observatory').analyze();
      expect(r.violations.map(v => `${t} ${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
      expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    await app.locator('#tuneOpen').click();
    expect((await new AxeBuilder({ page: app }).include('#tune').analyze()).violations.map(v => v.id)).toEqual([]);
  });
});

test.describe('Trial', () => {
  const right = async (app: Page) => { const i = await RS(app, '(c => c.choices.indexOf(c.answer))(RS.trial.current())'); await app.locator(`[data-choice="${i}"]`).click(); };
  const wrong = async (app: Page) => { const i = await RS(app, '(c => c.choices.findIndex(x => x !== c.answer))(RS.trial.current())'); await app.locator(`[data-choice="${i}"]`).click(); };

  test('a perfect run goes through five rings to the eye @mobile', async ({ app }) => {
    await app.locator('[data-start=daily]').click();
    for (let n = 1; n <= 15; n++) {
      await right(app);
      await expect(app.locator('.t-card.good')).toBeVisible();
      await app.locator('[data-next]').click();
      if (n % 3 === 0 && n < 15) {
        const w = app.locator('[data-wind]').first(), region = await w.getAttribute('data-wind');
        await w.click();
        expect(await RS(app, 'RS.trial.current().region')).toBe(region);
      }
    }
    await expect(app.locator('.t-end')).toContainText('You reached the eye'); await expect(app.locator('.t-end')).toContainText('15 of 15');
    await expect(app.locator('[data-start=daily]')).toBeDisabled();
    // it is still there after a reload
    await app.reload({ waitUntil: 'domcontentloaded' });
    await expect(app.locator('.codex summary')).toContainText('15 of');
    await expect(app.locator('[data-start=daily]')).toBeDisabled();
  });

  test('three wrong answers end the run, and the missed riddles can be practised', async ({ app }) => {
    await app.locator('[data-start=free]').click();
    for (let n = 0; n < 3; n++) { await wrong(app); await app.locator('[data-next]').click(); }
    await expect(app.locator('.t-end')).toContainText('The storm took you in ring 1');
    await app.locator('[data-start=again]').click();
    for (let n = 0; n < 3; n++) { await right(app); await app.locator('[data-next]').click(); }
    await expect(app.locator('.t-end')).toContainText('Practice done');
    await expect(app.locator('[data-start=again]')).toHaveCount(0);
  });

  test('hints cost charge, and number keys answer', async ({ app }) => {
    await app.locator('[data-start=free]').click();
    await app.locator('[data-hint=words]').click(); await app.locator('[data-hint=origin]').click();
    await expect(app.locator('.t-hinted p')).toHaveCount(2);
    expect(await RS(app, 'RS.trial.current().charge')).toBe(0);
    await expect(app.locator('[data-hint=device]')).toBeDisabled();
    const i = await RS(app, '(c => c.choices.indexOf(c.answer))(RS.trial.current())');
    await app.keyboard.press(String(i + 1));
    await expect(app.locator('.t-card.good')).toBeVisible();
    expect((await new AxeBuilder({ page: app }).include('#trial').analyze()).violations.map(v => v.id)).toEqual([]);
  });

  test('today’s storm is the same for two visitors', async ({ app, browser }) => {
    await app.locator('[data-start=daily]').click();
    const other = await (await browser.newContext()).newPage(); await open(other, app.url());
    await other.locator('[data-start=daily]').click();
    expect(await RS(other, 'JSON.stringify(RS.trial.current())')).toBe(await RS(app, 'JSON.stringify(RS.trial.current())'));
    await other.context().close();
  });
});

test.describe('Forge', () => {
  test('a text of your own joins the storm, counts, survives a reload and can be removed', async ({ app }) => {
    await app.locator('#forgeA').selectOption('home'); await app.locator('#forgeB').selectOption('hunger');
    await expect(app.locator('#forgeOut')).toContainText('Nobody in this collection has put home and hunger');
    await app.locator('#ownText').fill('<img src=x onerror=alert(1)> A house that eats guests');
    await app.locator('#ownAnswer').fill('An oven');
    await expect(app.locator('#ownTags')).toContainText('Guest');
    await app.getByRole('button', { name: 'Send it into the storm' }).click();
    await expect(app.locator('#ownNote')).toContainText(/First text to join .*home and hunger/);
    await expect(app.locator('#ownList li')).toHaveCount(1); await expect(app.locator('#ownList img')).toHaveCount(0);
    expect(await RS(app, "RS.frags().some(f => f.text.includes('eats guests'))")).toBe(true);
    await expect(app.locator('#forgeOut')).toContainText('1 text already holds');
    await app.reload({ waitUntil: 'domcontentloaded' });
    await expect(app.locator('#ownList li')).toHaveCount(1);
    await app.locator('#ownList [data-drop]').click();
    await expect(app.locator('#ownList li')).toHaveCount(0);
    expect(await RS(app, 'RS.items.length')).toBe(345);
  });

  test('an incomplete text is not sent', async ({ app }) => {
    await app.getByRole('button', { name: 'Send it into the storm' }).click();
    await expect(app.locator('#ownNote')).toContainText('It needs a text'); await expect(app.locator('#ownText')).toBeFocused();
  });

  test('an unwritten pair in the drawer leads to the forge', async ({ app }) => {
    await app.locator('#rankList [data-word=home]').click();
    await app.locator('#drawer [data-forge]').first().click();
    await expect(app.locator('#drawer')).toBeHidden(); await expect(app.locator('#forgeA')).toBeFocused();
  });

  test('broken storage does not break the page', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('riddlestorm.own', '[{"id":1,"text":5},null,{"id":"a","text":"x","answer":"y","m":["nope"]}]'); localStorage.setItem('riddlestorm.codex', '{"seen":null,"daily":null}'); });
    await open(page);
    expect(await RS(page, 'RS.items.length')).toBe(345);
    await expect(page.locator('[data-start=daily]')).toBeEnabled();
  });
});
