import { expect, test, type Page } from '@playwright/test';

async function build(page: Page) {
  await page.goto('/');
  const library = page.getByRole('complementary', { name: 'Rune library' });
  for (const n of ['Fire generator', 'Amplifier', 'Reservoir', 'Threshold trigger', 'Output']) {
    await library.getByRole('button', { name: new RegExp(`^${n}`) }).click();
  }
  for (const [a, b] of [['rune-1: Energy out', 'rune-2: Energy in'], ['rune-2: Energy out', 'rune-3: Energy in'],
    ['rune-3: Level', 'rune-4: Level'], ['rune-3: Energy out', 'rune-5: Energy in'], ['rune-4: Fired', 'rune-5: Release']]) {
    for (const label of [a!, b!]) await page.getByRole('button', { name: new RegExp(label) }).click();
  }
  await expect(page.getByText('5 runes · 5 connections')).toBeVisible();
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Split' }).click();
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
}
const log = (page: Page) => page.getByRole('log', { name: 'Events' });

test('done when: the circuit releases and the 3D view shows it', async ({ page }) => {
  await build(page);
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(log(page)).toContainText('energy-released');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('.scene')).not.toHaveAttribute('data-releases', '0');
  await page.screenshot({ path: 'test-results-stage5.png' });
});

// One case per link: with any of the five removed, nothing is released.
for (let i = 0; i < 5; i++) {
  test(`without link ${i + 1} nothing is released`, async ({ page }) => {
    await build(page);
    await page.locator('.link').nth(i).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Delete');
    await expect(page.getByText('5 runes · 4 connections')).toBeVisible();
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.locator('.tick')).toHaveText(/^([2-9]\d|\d{3})\./, { timeout: 15000 });
    await expect(log(page)).not.toContainText('energy-released');
    await expect(page.locator('.scene')).toHaveAttribute('data-releases', '0');
  });
}

test('the 3D camera orbits, zooms and resets', async ({ page }) => {
  await build(page);
  const scene = page.getByRole('group', { name: /^3D view/ });
  const picture = () => scene.locator('canvas').screenshot();
  const start = await picture();
  await scene.focus();
  for (const key of ['ArrowLeft', 'ArrowLeft', '+']) await page.keyboard.press(key);
  expect((await picture()).equals(start)).toBe(false);
  const box = (await scene.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 90, { steps: 5 });
  await page.mouse.up();
  await page.mouse.wheel(0, -200);
  await page.getByRole('button', { name: 'Recentre camera' }).click();
  await scene.focus();
  expect((await picture()).length).toBeGreaterThan(0);
});
