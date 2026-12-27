import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const count = /runes · \d+ connections/;

test('work survives a reload and a save and open', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Amplifier/ }).click();
  await page.getByRole('spinbutton', { name: 'Gain (×)' }).fill('4');
  await page.getByRole('spinbutton', { name: 'Gain (×)' }).press('Enter');
  await page.reload();
  await expect(page.getByText(count)).toHaveText('1 runes · 0 connections');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const path = info.outputPath('saved.json');
  await (await download).saveAs(path);
  expect(JSON.parse(readFileSync(path, 'utf8')).uses.runes).toEqual([{ id: 'core.amplifier', version: 1 }]);

  await page.getByRole('button', { name: 'Amplifier rune-1', exact: true }).focus();
  await page.keyboard.press('Delete');
  await page.getByLabel('Open project file').setInputFiles(path);
  await expect(page.getByText(count)).toHaveText('1 runes · 0 connections');
  await page.getByRole('button', { name: 'Amplifier rune-1', exact: true }).focus();
  await expect(page.getByRole('spinbutton', { name: 'Gain (×)' })).toHaveValue('4');
});

test('an unreadable autosave is reported and set aside', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('enmajutsu.project', 'broken'));
  await page.reload();
  await expect(page.getByText(/could not be opened/)).toBeVisible();
  await page.getByRole('button', { name: /^Amplifier/ }).click();
  expect(await page.evaluate(() => localStorage.getItem('enmajutsu.project.unreadable'))).toBe('broken');
  await page.reload();
  await expect(page.getByText(count)).toHaveText('1 runes · 0 connections');
});
