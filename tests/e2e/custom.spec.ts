import { expect, test } from '@playwright/test';

const port = (id: string, direction: string) => ({ id, name: id === 'in' ? 'Energy in' : 'Energy out', type: 'energy', direction });

test('a project with a custom rune opens, and survives a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Amplifier/ }).click();
  const project = JSON.parse(await page.evaluate(() => localStorage.getItem('enmajutsu.project')!));
  project.definitions.operations.push({ id: 'me.halve', version: 1, name: 'Halve', domain: 'energy', inputs: [port('in', 'input')], outputs: [port('out', 'output')],
    requiredProperties: [], modifiedProperties: [], executionMode: 'continuous', operationType: 'transformation',
    behaviour: { kind: 'program', steps: [{ consume: ['*', 'quantity', 0.5] }] } });
  project.definitions.runes.push({ id: 'me.halver', version: 1, name: 'Halver', category: 'Transforms', description: 'Halves.', colour: '#888888', glyph: 'M2 2h4',
    ports: [port('in', 'input'), port('out', 'output')], properties: [], execution: {}, operations: [{ id: 'me.halve', version: 1 }] });
  Object.assign(project.circles[0].runes[0], { definitionId: 'me.halver', configuration: {} });
  project.uses = { domains: [], properties: [], operations: [], runes: [] };
  await page.getByLabel('Open project file').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect(page.getByRole('button', { name: 'Halver rune-1', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Halver rune-1', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('an expression published in the lab runs in a circuit and survives a reload', async ({ page }) => {
  const nav = page.getByRole('navigation');
  await page.goto('/');
  await nav.getByRole('button', { name: 'Domains' }).click();
  await page.getByRole('button', { name: 'Expression lab', exact: true }).click();
  await page.getByRole('textbox', { name: 'Rune name' }).fill('Doubler');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published Doubler, version 1')).toBeVisible();
  await nav.getByRole('button', { name: 'Circle' }).click();
  const library = page.getByRole('complementary', { name: 'Rune library' });
  for (const n of ['Fire generator', 'Doubler', 'Reservoir', 'Threshold trigger', 'Output']) await library.getByRole('button', { name: new RegExp(`^${n}`) }).click();
  for (const pair of [['rune-1: Energy out', 'rune-2: Energy in'], ['rune-2: Energy out', 'rune-3: Energy in'], ['rune-3: Level', 'rune-4: Level'],
    ['rune-3: Energy out', 'rune-5: Energy in'], ['rune-4: Fired', 'rune-5: Release']]) {
    for (const label of pair) await page.getByRole('button', { name: new RegExp(label) }).click();
  }
  await page.reload();
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('log', { name: 'Events' })).toContainText('intensity 4', { timeout: 30000 });
});
