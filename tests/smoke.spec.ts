import { test, expect } from '@playwright/test';

test('login page is reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Swag Labs');
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
});
