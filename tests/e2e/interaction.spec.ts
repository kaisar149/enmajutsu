import { expect, test } from '@playwright/test';

test('an interaction can be authored, tested and activated', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await page.getByRole('button', { name: 'New domain' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Resonance');
  await page.getByRole('button', { name: 'Add interaction' }).click();
  const form = page.getByRole('region', { name: 'Interactions' });
  await form.getByRole('textbox', { name: 'Interaction name' }).fill('Ringing flame');
  await form.getByRole('checkbox', { name: 'Elemental' }).check();
  await form.getByRole('button', { name: 'Add energy cost' }).click();
  await expect(form.getByRole('status', { name: 'Interaction test result' })).toContainText('energy used');
  await page.getByRole('button', { name: 'Validate' }).click();
  await page.getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByText('Activated Resonance, version 1')).toBeVisible();
});

test('the inspector lists findings for two domains', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Domains' }).click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'problems' })).toContainText('0 problems');
});
