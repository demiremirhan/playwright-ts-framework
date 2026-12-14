import { test, expect } from '../fixtures/test';
import { PASSWORD, USERS } from '../test-data/users';

test.describe('Login', () => {
  test('standard user can log in successfully', async ({ page, loginPage, productsPage }) => {
    await loginPage.login(USERS.standard, PASSWORD);

    await expect(page).toHaveURL(/\/inventory\.html$/);
    await expect(productsPage.title).toHaveText('Products');
  });

  test('locked-out user sees an error message', async ({ loginPage }) => {
    await loginPage.login(USERS.lockedOut, PASSWORD);

    await expect(loginPage.errorMessage).toContainText('locked out');
  });

  test('invalid credentials show an error message', async ({ loginPage }) => {
    await loginPage.login('invalid_user', 'wrong_password');

    await expect(loginPage.errorMessage).toContainText('do not match');
  });
});
