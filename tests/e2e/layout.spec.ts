import { expect, test } from '@playwright/test';

test('the rune library is a three-wide icon grid with a description on hover and focus', async ({ page }) => {
  await page.goto('/');
  const library = page.getByRole('complementary', { name: 'Rune library' });
  const sources = library.locator('.group', { has: page.getByRole('heading', { name: 'Sources' }) }).locator('.tile');
  await expect(sources).toHaveCount(6);
  const boxes = await sources.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(boxes.slice(0, 3)).size).toBe(1);
  expect(boxes[3]).toBeGreaterThan(boxes[0]!);
  const drawn = await sources.locator('path').evaluateAll((all) => all.map((p) => p.getAttribute('d')));
  expect(new Set(drawn).size).toBe(6);
  await sources.first().hover();
  await expect(page.getByRole('tooltip')).toContainText('Produces');
  await page.mouse.move(640, 300);
  await expect(page.getByRole('tooltip')).toBeHidden();
  await library.getByRole('button', { name: 'Amplifier' }).focus();
  await expect(page.getByRole('tooltip')).toContainText('Raises the strength');
});

for (const [section, left, right] of [['Domains', 'Domain library', 'Domain inspector'], ['Laws', 'Rule library', 'Law inspector']] as const) {
  test(`${section} has the circle tab's side panels and no page scroll`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation').getByRole('button', { name: section }).click();
    for (const name of [left, right]) expect((await page.getByRole('complementary', { name }).boundingBox())!.width).toBe(300);
    await page.setViewportSize({ width: 900, height: 520 });
    await page.getByRole('button', { name: `Show ${left.toLowerCase()}` }).press('Enter');
    await expect(page.getByRole('complementary', { name: left })).toBeVisible();
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([900, 520]);
  });
}

test('library categories reorder by drag and by arrow keys, and stay reordered', async ({ page }) => {
  await page.goto('/');
  const library = page.getByRole('complementary', { name: 'Rune library' });
  const heads = library.getByRole('heading', { level: 2 }).filter({ has: page.locator('.category-head') });
  const head = (name: string) => library.getByRole('button', { name: `Move ${name}`, exact: true });

  await head('Sources').dragTo(head('Transforms'), { targetPosition: { x: 20, y: 2 } });
  await expect(heads.first()).toHaveText('Sources');
  await page.reload();
  await expect(heads.first()).toHaveText('Sources');

  await head('Sources').focus();
  await page.keyboard.press('ArrowDown');
  await expect(heads.nth(1)).toHaveText('Sources');
  await expect(head('Sources')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(heads.first()).toHaveText('Sources');

  // A category can also go to the very end. A tall window keeps both ends of the list on screen.
  await page.setViewportSize({ width: 1280, height: 1200 });
  const structure = library.locator('.category', { has: page.getByRole('button', { name: 'Move Structure' }) });
  await head('Sources').dragTo(structure, { targetPosition: { x: 20, y: (await structure.boundingBox())!.height - 4 } });
  await expect(heads.last()).toHaveText('Sources');
  await expect(page.getByText('0 runes · 0 connections')).toBeVisible();
});
