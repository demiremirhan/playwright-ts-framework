import { test, expect } from '../fixtures/test';

const PASSWORD = 'secret_sauce';

test.describe('Login', () => {
  test('standard user can log in successfully', async ({ page, loginPage }) => {
    await loginPage.login('standard_user', PASSWORD);

    await expect(page).toHaveURL(/\/inventory\.html$/);
    await expect(page.getByTestId('title')).toHaveText('Products');
  });

  test('locked-out user sees an error message', async ({ loginPage }) => {
    await loginPage.login('locked_out_user', PASSWORD);

    await expect(loginPage.errorMessage).toContainText('locked out');
  });

  test('invalid credentials show an error message', async ({ loginPage }) => {
    await loginPage.login('invalid_user', 'wrong_password');

    await expect(loginPage.errorMessage).toContainText('do not match');
  });
});
