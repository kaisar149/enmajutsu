import { expect, test } from '@playwright/test';

test('builds an expression visually and sees the result', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Domains' }).or(page.getByRole('button', { name: 'Domains', exact: true })).click();
  await page.getByRole('button', { name: 'Expression lab', exact: true }).click();
  await expect(page.getByText('Result: 4')).toBeVisible();
  await page.getByRole('combobox', { name: 'Node kind' }).first().selectOption('+');
  await page.getByRole('spinbutton', { name: 'Number' }).last().fill('3');
  await expect(page.getByText('Result: 7')).toBeVisible();
});
