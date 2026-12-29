import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
};

test('a domain goes from draft to active, deprecated and a new version, surviving reload', async ({ page }) => {
  await open(page);
  const library = page.getByRole('complementary', { name: 'Domain library' });
  await library.getByRole('button', { name: 'New domain' }).click();
  await page.getByRole('button', { name: 'Validate' }).click();
  await expect(page.getByText('The domain has no name.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Activate' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Resonance');
  await expect(page.getByRole('textbox', { name: 'Id' })).toHaveValue('resonance');
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await library.getByRole('button', { name: /Resonance v1 · Draft/ }).click();
  await page.getByRole('button', { name: 'Validate' }).click();
  await page.getByRole('button', { name: 'Activate' }).click();
  await expect(library.getByRole('button', { name: /Resonance v1 · Active/ })).toBeVisible();
  await page.getByRole('button', { name: 'Deprecate' }).click();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await library.getByRole('button', { name: /Resonance v1 · Deprecated/ }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const file = await readFile(await (await download).path());

  await page.getByRole('button', { name: 'New version' }).click();
  await page.getByRole('button', { name: 'Delete draft' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(library.getByRole('button', { name: /Resonance v2 · Draft/ })).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await page.getByLabel('Import domain file').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: file });
  await expect(library.getByRole('button', { name: /Resonance v1 · Active/ })).toBeVisible();
});

test('the draft form fits the minimum window and works by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 520 });
  await open(page);
  await page.getByRole('button', { name: 'Show domain library' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'New domain' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Name', exact: true }).focus();
  await page.keyboard.type('Echo');
  await page.getByRole('button', { name: 'Validate' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Passed/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/min.png' });
});

test('a property is authored, checked inline, reused and published', async ({ page }) => {
  await open(page);
  const library = page.getByRole('complementary', { name: 'Domain library' });
  await library.getByRole('button', { name: 'New domain' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Resonance');
  await page.getByRole('button', { name: 'Add property' }).click();
  await page.getByLabel('Property name').fill('Pitch');
  await page.getByLabel('Meaning').fill('temperature');
  await page.getByLabel('Unit').fill('Hz');
  await expect(page.locator('.field-error')).toContainText('temperature is measured in K');
  await page.getByLabel('Meaning').fill('pitch');
  await expect(page.locator('.field-error')).toHaveCount(0);
  await page.getByLabel('Default').fill('440');
  await page.getByRole('combobox', { name: 'Reuse a property' }).selectOption('time');
  await page.getByRole('button', { name: 'Remove Pitch' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await library.getByRole('button', { name: /Resonance v1 · Draft/ }).click();
  await expect(page.getByLabel('Default')).toHaveValue('440');
  await page.getByRole('button', { name: 'Validate' }).click();
  await page.getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('reused from Temporal')).toBeVisible();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await library.getByRole('button', { name: /Resonance/ }).click();
  await expect(page.getByText(/number · rune · pitch · default 440 Hz/)).toBeVisible();
  await page.getByRole('button', { name: 'New version' }).click();
  await expect(page.getByText('Unchanged · resonance.pitch · version 1')).toBeVisible();
  await page.setViewportSize({ width: 900, height: 520 });
  await page.getByLabel('Default').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/prop.png' });
});

test('an operation is built visually, tested, published and run in a circuit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const nav = page.getByRole('navigation');
  const library = page.getByRole('complementary', { name: 'Domain library' });
  await library.getByRole('button', { name: 'New domain' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Resonance');
  await page.getByRole('button', { name: 'Add property' }).click();
  await page.getByLabel('Property name').fill('Gain');
  await page.getByLabel('Meaning', { exact: true }).fill('gain');
  await page.getByLabel('Default').fill('3');
  await page.getByRole('button', { name: 'Add operation' }).click();
  await page.getByLabel('Operation name').fill('Resonate');
  await page.getByRole('button', { name: 'Add input' }).click();
  await page.getByRole('combobox', { name: 'Source of input' }).selectOption({ label: 'Property: Gain' });
  await page.getByRole('textbox', { name: 'Input name' }).fill('gain');
  await page.getByRole('button', { name: 'Add output' }).click();
  const output = page.getByRole('group', { name: 'Output intensity' });
  await output.getByRole('combobox', { name: 'Node kind' }).selectOption('$gain');
  await expect(page.getByRole('status', { name: 'Test result' })).toContainText('intensity 3');
  await page.getByRole('button', { name: 'Validate' }).click();
  await page.getByRole('button', { name: 'Activate' }).click();

  await nav.getByRole('button', { name: 'Circle' }).click();
  const runes = page.getByRole('complementary', { name: 'Rune library' });
  for (const n of ['Fire generator', 'Resonate', 'Reservoir', 'Threshold trigger', 'Output']) await runes.getByRole('button', { name: new RegExp(`^${n}`) }).click();
  for (const pair of [['rune-1: Energy out', 'rune-2: Energy in'], ['rune-2: Energy out', 'rune-3: Energy in'], ['rune-3: Level', 'rune-4: Level'],
    ['rune-3: Energy out', 'rune-5: Energy in'], ['rune-4: Fired', 'rune-5: Release']]) {
    for (const label of pair) await page.getByRole('button', { name: new RegExp(label) }).click();
  }
  await page.reload();
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('log', { name: 'Events' })).toContainText('intensity 3', { timeout: 30000 });

  await nav.getByRole('button', { name: 'Domains' }).click();
  await library.getByRole('button', { name: /Resonance/ }).click();
  await page.getByRole('button', { name: 'New version' }).click();
  await expect(page.getByText('Unchanged · resonance.resonate · version 1')).toBeVisible();
  await page.setViewportSize({ width: 900, height: 520 });
  await page.getByRole('status', { name: 'Test result' }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/op.png' });
  expect(errors).toEqual([]);
});
