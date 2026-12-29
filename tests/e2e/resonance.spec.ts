import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Roadmap 8.7: a new domain made, run, exported and imported entirely through the interface. */
const kind = (node: Locator, value: string) => node.getByLabel('Node kind').first().selectOption(value);

async function build(page: Page) {
  const library = page.getByRole('complementary', { name: 'Rune library' });
  for (const n of ['Fire generator', 'Resonate', 'Reservoir', 'Threshold trigger', 'Output']) await library.getByRole('button', { name: new RegExp(`^${n}`) }).click();
  for (const pair of [['rune-1: Energy out', 'rune-2: Energy in'], ['rune-2: Energy out', 'rune-3: Energy in'], ['rune-3: Level', 'rune-4: Level'],
    ['rune-3: Energy out', 'rune-5: Energy in'], ['rune-4: Fired', 'rune-5: Release']]) {
    for (const label of pair) await page.getByRole('button', { name: new RegExp(label) }).click();
  }
}
async function release(page: Page) {
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
  await page.getByRole('button', { name: 'Play' }).click();
  const line = page.getByRole('log', { name: 'Events' }).locator('.event').filter({ hasText: 'energy-released' }).last();
  await expect(line).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Pause' }).click();
  return (await line.textContent())!;
}
const domains = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
const circle = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Circle' }).click();

test('Resonance acceptance demonstration', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await domains(page);
  await page.getByRole('button', { name: 'New domain' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Resonance');
  await page.getByRole('button', { name: 'Add property' }).click();
  await page.getByLabel('Property name').fill('Pitch');
  await page.getByLabel('Meaning', { exact: true }).fill('wave-pitch');
  await page.getByLabel('Default', { exact: true }).fill('3');

  await page.getByRole('button', { name: 'Add operation' }).click();
  const op = page.getByRole('region', { name: 'Operations' });
  await op.getByLabel('Operation name').fill('Resonate');
  for (const [i, name, source] of [[0, 'pitch', 'Property: Pitch'], [1, 'energy', 'Energy’s quantity']] as const) {
    await op.getByRole('button', { name: 'Add input' }).click();
    await op.getByLabel('Input name').nth(i).fill(name);
    await op.getByLabel(`Source of ${name}`).selectOption({ label: source });
  }
  await op.getByRole('button', { name: 'Add output' }).click();
  await op.getByLabel('Output 1 writes').selectOption('frequency');
  const out = op.getByRole('group', { name: 'Output frequency' });
  await kind(out, '$pitch');
  await kind(out, 'as');
  await out.getByLabel('Meaning to convert to').fill('frequency');
  await op.getByRole('button', { name: 'Add energy cost' }).click();
  const cost = op.getByRole('group', { name: 'Energy cost' });
  await kind(cost, '$energy');
  await kind(cost, '*');
  await cost.getByLabel('Number').fill('0.1');
  await expect(op.getByRole('status', { name: 'Test result' })).toHaveText('frequency 3, energy used 10');

  await page.getByRole('button', { name: 'Add interaction' }).click();
  const ix = page.getByRole('region', { name: 'Interactions' });
  await ix.getByLabel('Interaction name').fill('Ringing flame');
  await ix.getByRole('checkbox', { name: 'Elemental' }).check();
  await ix.getByRole('button', { name: 'Add input' }).click();
  await ix.getByLabel('Input name').fill('pitch');
  await ix.getByLabel('Source of pitch').selectOption({ label: 'Required property: Pitch' });
  await ix.getByRole('button', { name: 'Add output' }).click();
  await ix.getByLabel('Output 1 writes').selectOption('temperature');
  const heat = ix.getByRole('group', { name: 'Output temperature' });
  await kind(heat, '$pitch');
  await kind(heat, '*');
  await heat.getByLabel('Number').fill('100');
  await kind(heat, 'as');
  await heat.getByLabel('Meaning to convert to').fill('temperature');
  await ix.getByRole('button', { name: 'Add stability cost' }).click();
  await ix.getByRole('group', { name: 'Stability cost' }).getByLabel('Number').fill('0.1');
  await page.getByRole('button', { name: 'Validate' }).click();
  await page.getByRole('button', { name: 'Activate' }).click();

  await circle(page);
  await build(page);
  const first = await release(page);
  for (const part of ['frequency 3 Hz', 'temperature 300 K', 'Ringing flame applied']) expect(first).toContain(part);
  await page.getByText('Last release', { exact: true }).click();
  const detail = page.getByRole('list', { name: 'Last release' });
  await expect(detail).toContainText('stability 1 → 0.9');
  await expect(detail).toContainText('resonance.ringing-flame: applied');
  await page.getByRole('button', { name: 'Reset' }).click();
  expect(await release(page)).toBe(first);

  await domains(page);
  await page.getByRole('button', { name: /Resonance v1/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const file = readFileSync(await (await download).path(), 'utf8');

  const other = await (await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 1280, height: 820 } })).newPage();
  await other.goto('/');
  await domains(other);
  const load = (text: string) => other.getByLabel('Import domain file').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  const broken = JSON.parse(file);
  broken.dependencies.domains = [];
  await load(JSON.stringify(broken));
  await expect(other.getByText('Could not import r.json')).toBeVisible();
  await expect(other.getByRole('button', { name: /Resonance v1/ })).toHaveCount(0);
  await load(file);
  await expect(other.getByRole('button', { name: /Resonance v1/ })).toBeVisible();
  await circle(other);
  await build(other);
  expect(await release(other)).toBe(first);
});
