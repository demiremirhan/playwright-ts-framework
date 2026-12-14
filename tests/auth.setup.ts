import { test as setup, expect } from '../fixtures/test';
import { STANDARD_USER_STATE } from '../fixtures/auth';
import { PASSWORD, USERS } from '../test-data/users';

setup('log in as standard user', async ({ page, loginPage }) => {
  await loginPage.login(USERS.standard, PASSWORD);
  await expect(page).toHaveURL(/\/inventory\.html$/);

  await page.context().storageState({ path: STANDARD_USER_STATE });
});
