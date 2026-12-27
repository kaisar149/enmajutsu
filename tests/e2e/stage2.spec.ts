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

test('done when: four runes, connected, fully undone and redone', async ({ page }) => {
  for (const n of ['Fire generator', 'Amplifier', 'Reservoir', 'Threshold trigger']) await add(page, n);
  for (const [a, b] of [['rune-1: Energy out', 'rune-2: Energy in'], ['rune-2: Energy out', 'rune-3: Energy in'], ['rune-3: Level', 'rune-4: Level']]) {
    await port(page, a!).click();
    await port(page, b!).click();
  }
  const count = page.getByText(/runes · \d+ connections/);
  await expect(count).toHaveText('4 runes · 3 connections');
  const undo = page.getByRole('button', { name: 'Undo', exact: true }).first();
  while (await undo.isEnabled()) await undo.click();
  await expect(count).toHaveText('0 runes · 0 connections');
  const redo = page.getByRole('button', { name: 'Redo' });
  while (await redo.isEnabled()) await redo.click();
  await expect(count).toHaveText('4 runes · 3 connections');
});

test('selects several, groups, arranges and duplicates', async ({ page }) => {
  for (const n of ['Fire generator', 'Amplifier', 'Reservoir']) await add(page, n);
  await page.keyboard.press('Control+a');
  await expect(page.getByRole('heading', { name: '3 runes' })).toBeVisible();
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Amplifier rune-2', exact: true }).click();
  await expect(page.getByRole('heading', { name: '3 runes' })).toBeVisible();
  await page.getByRole('button', { name: 'Space around circle' }).click();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByText('6 runes · 0 connections')).toBeVisible();
  await page.screenshot({ path: 'test-results-group.png' });
});

test('draws a line and a closed path', async ({ page }) => {
  const canvas = page.getByRole('group', { name: 'Magic circle editor' });
  const tools = page.getByRole('group', { name: 'Tool' });
  await tools.getByRole('button', { name: 'Line' }).click();
  await canvas.click({ position: { x: 60, y: 60 } });
  await canvas.click({ position: { x: 160, y: 60 } });
  await expect(page.locator('.shape')).toHaveCount(3);
  await tools.getByRole('button', { name: 'Path' }).click();
  for (const [x, y] of [[80, 120], [180, 130], [120, 220], [80, 120]]) await canvas.click({ position: { x: x!, y: y! } });
  await expect(page.locator('.shape')).toHaveCount(4);
  await expect(page.getByRole('spinbutton', { name: 'Point 3 X' })).toBeVisible();
  await page.setViewportSize({ width: 900, height: 520 });
  const off = await page.locator('.toolbar > *').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > 900).length);
  expect(off).toBe(0);
  await page.screenshot({ path: 'test-results-min.png' });
});

test('shift-drag selects, and dragging moves the selection as one undo step', async ({ page }) => {
  for (const n of ['Fire generator', 'Amplifier']) await add(page, n);
  await page.keyboard.press('Escape');
  const canvas = (await page.getByRole('group', { name: 'Magic circle editor' }).boundingBox())!;
  await page.keyboard.down('Shift');
  await page.mouse.move(canvas.x + 5, canvas.y + 5);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width - 5, canvas.y + canvas.height - 5, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByRole('heading', { name: '2 runes' })).toBeVisible();
  const bodies = page.locator('.rune .body');
  const before = [(await bodies.nth(0).boundingBox())!, (await bodies.nth(1).boundingBox())!];
  await page.mouse.move(before[0]!.x + 10, before[0]!.y + 10);
  await page.mouse.down();
  await page.mouse.move(before[0]!.x + 90, before[0]!.y + 70, { steps: 5 });
  await page.mouse.up();
  expect((await bodies.nth(1).boundingBox())!.x).not.toBeCloseTo(before[1]!.x, 0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await bodies.nth(0).boundingBox())!.x).toBeCloseTo(before[0]!.x, 0);
  expect((await bodies.nth(1).boundingBox())!.x).toBeCloseTo(before[1]!.x, 0);
});
