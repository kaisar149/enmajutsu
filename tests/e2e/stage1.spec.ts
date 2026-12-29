import { expect, test } from '@playwright/test';

const noPageScroll = async (page: import('@playwright/test').Page, w: number, h: number) =>
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([w, h]);

for (const [width, height] of [[900, 520], [1280, 820]] as const) {
  for (const theme of ['Dark', 'Light']) {
    test(`smoke: ${theme} at ${width}x${height}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.getByRole('button', { name: theme, exact: true }).click();
      await noPageScroll(page, width, height);
      expect(await page.locator('.toolbar').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
      await page.screenshot({ path: `test-results-${theme}-${width}.png` });
      for (const s of ['Domains', 'Laws', 'Lab', 'Archive', 'World']) {
        await page.getByRole('navigation').getByRole('button', { name: s }).press('Enter');
        await expect(s === 'Domains' ? page.getByRole('group', { name: 'Domain view' }) : s === 'Laws' ? page.getByRole('textbox', { name: 'Law source definition' }) : page.getByRole('button', { name: 'Open the circle' })).toBeVisible();
        await noPageScroll(page, width, height);
      }
      await page.getByRole('button', { name: 'Open the circle' }).press('Enter');
      await expect(page.getByRole('group', { name: 'Magic circle editor' })).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}

test('panel widths, pinning and the 300ms auto-hide', async ({ page }) => {
  await page.goto('/');
  const library = page.getByRole('complementary', { name: 'Rune library' });
  expect((await library.boundingBox())!.width).toBe(300);
  await page.getByRole('button', { name: 'Pin rune library' }).click();
  await page.mouse.move(640, 300);
  await expect(library).toBeHidden();
  const show = page.getByRole('button', { name: 'Show rune library' });
  await show.hover();
  await expect(library).toBeVisible();
  await page.mouse.move(640, 300);
  await expect(library).toBeHidden();
  await page.reload();
  await expect(library).toBeHidden();
});

test('a focused field keeps an auto-hidden panel open', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 520 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Show rune library' }).press('Enter');
  await page.getByRole('button', { name: /^Amplifier/ }).press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary', { name: 'Rune library' })).toBeHidden();
  await page.getByRole('button', { name: 'Show inspector' }).press('Enter');
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await page.getByRole('spinbutton', { name: 'Gain (×)' }).focus();
  await inspector.hover();
  await page.mouse.move(100, 200);
  await page.waitForTimeout(600);
  await expect(inspector).toBeVisible();
});

test('the dock collapses from the keyboard', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Event log' });
  await expect(page.getByText('No events yet.')).toBeVisible();
  await toggle.press('Enter');
  await expect(page.getByText('No events yet.')).toBeHidden();
});
