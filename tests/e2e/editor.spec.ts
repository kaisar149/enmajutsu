import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

const add = (page: Page, name: string) => page.getByRole('complementary', { name: 'Rune library' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
const port = (page: Page, label: string) => page.getByRole('button', { name: new RegExp(label) });

test('builds a circuit, deletes a rune and undoes it', async ({ page }) => {
  for (const name of ['Fire generator', 'Amplifier', 'Reservoir', 'Threshold trigger', 'Output']) await add(page, name);
  const links = [
    ['rune-1: Energy out', 'rune-2: Energy in'], ['rune-2: Energy out', 'rune-3: Energy in'], ['rune-3: Level', 'rune-4: Level'],
    ['rune-3: Energy out', 'rune-5: Energy in'], ['rune-4: Fired', 'rune-5: Release'],
  ];
  for (const [from, to] of links) {
    await port(page, from!).click();
    await port(page, to!).click();
  }
  await expect(page.getByText('5 runes · 5 connections')).toBeVisible();
  await page.screenshot({ path: 'test-results-dark.png' });

  await page.getByRole('button', { name: 'Reservoir rune-3', exact: true }).focus();
  await page.keyboard.press('Delete');
  await expect(page.getByText('4 runes · 2 connections')).toBeVisible();
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('5 runes · 5 connections')).toBeVisible();

  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await page.getByRole('button', { name: 'Sky' }).click();
  await page.getByRole('button', { name: 'Amplifier rune-2', exact: true }).focus();
  await page.screenshot({ path: 'test-results-light.png' });
});

test('drags a rune as one undo step and edits its properties', async ({ page }) => {
  await add(page, 'Amplifier');
  const x = page.getByRole('spinbutton', { name: 'X' });
  const before = await x.inputValue();
  const box = (await page.locator('.rune .body').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 90, { steps: 8 });
  await page.mouse.up();
  await expect(x).not.toHaveValue(before);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(x).toHaveValue(before);

  const gain = page.getByRole('spinbutton', { name: 'Gain (×)' });
  await gain.fill('99');
  await gain.press('Enter');
  await expect(gain).toHaveValue('10');
});

test('applies a template and fits the minimum window', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 520 });
  await page.getByRole('combobox', { name: 'New circle from template' }).selectOption('multi-ring');
  await expect(page.locator('.shape')).toHaveCount(6);
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([900, 520]);
  const offRight = await page.locator('.toolbar > *').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > 900).length);
  expect(offRight).toBe(0);
  await page.screenshot({ path: 'test-results-min.png' });
});

test('keeps a typed value when the canvas is clicked', async ({ page }) => {
  await add(page, 'Amplifier');
  await page.getByRole('spinbutton', { name: 'Gain (×)' }).fill('5');
  await page.getByRole('group', { name: 'Magic circle editor' }).click({ position: { x: 20, y: 20 } });
  await page.getByRole('button', { name: 'Amplifier rune-1', exact: true }).focus();
  await expect(page.getByRole('spinbutton', { name: 'Gain (×)' })).toHaveValue('5');
});

test('connects and disconnects with the keyboard alone', async ({ page }) => {
  await add(page, 'Fire generator');
  await add(page, 'Amplifier');
  await port(page, 'rune-1: Energy out').focus();
  await page.keyboard.press('Enter');
  await port(page, 'rune-2: Energy in').focus();
  await page.keyboard.press('Space');
  await expect(page.getByText('2 runes · 1 connections')).toBeVisible();
  await page.getByRole('button', { name: /energy link from/ }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Delete');
  await expect(page.getByText('2 runes · 0 connections')).toBeVisible();
});
