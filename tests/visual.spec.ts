import { test, expect } from '../fixtures/test';
import { PASSWORD, USERS } from '../test-data/users';

/**
 * One baseline for both tests, recorded from standard_user on Linux only
 * (workflow "Update visual baselines"; see docs/adr/0004-mocking-visual-flaky.md).
 */
const INVENTORY_SNAPSHOT = 'inventory-list.png';

test.describe('Visual regression: inventory list', () => {
  test(
    'standard user matches the baseline',
    { tag: '@baseline' },
    async ({ loginPage, productsPage }) => {
      await loginPage.login(USERS.standard, PASSWORD);
      await expect(productsPage.items).toHaveCount(6);

      await expect(productsPage.inventoryList).toHaveScreenshot(INVENTORY_SNAPSHOT);
    },
  );

  test('visual user deviates from the baseline', async ({ loginPage, productsPage }) => {
    // Expected failure: proves the screenshot check catches visual_user's known UI bugs.
    // If this test ever passes, the check has gone blind (or the bugs were fixed).
    test.fail();
    await loginPage.login(USERS.visual, PASSWORD);
    await expect(productsPage.items).toHaveCount(6);

    await expect(productsPage.inventoryList).toHaveScreenshot(INVENTORY_SNAPSHOT);
  });
});
