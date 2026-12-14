import { test, expect } from '../fixtures/test';
import { STANDARD_USER_STATE } from '../fixtures/auth';
import { PASSWORD, USERS } from '../test-data/users';
import { PRODUCTS } from '../test-data/products';

const SCRIPT_DELAY_MS = 2_000;

test.describe('Network conditions', () => {
  test.describe('logged in', () => {
    test.use({ storageState: STANDARD_USER_STATE });

    test('products page stays usable when product images fail to load', async ({
      page,
      productsPage,
    }) => {
      let blockedImages = 0;
      await page.route('**/*', async (route) => {
        if (route.request().resourceType() === 'image') {
          blockedImages++;
          await route.abort('failed');
        } else {
          await route.continue();
        }
      });

      await productsPage.goto();

      await expect(productsPage.items).toHaveCount(6);
      await productsPage.addToCart(PRODUCTS.backpack);
      await expect(productsPage.cartBadge).toHaveText('1');
      // Guards against a silent no-op: the route must actually have blocked something.
      await expect.poll(() => blockedImages).toBeGreaterThan(0);
    });
  });

  test(`login works when scripts arrive ${SCRIPT_DELAY_MS} ms late`, async ({
    page,
    loginPage,
    productsPage,
  }) => {
    let delayedScripts = 0;
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() === 'script') {
        delayedScripts++;
        await new Promise((resolve) => setTimeout(resolve, SCRIPT_DELAY_MS));
      }
      await route.continue();
    });
    // The fixture already opened the page; load it again so the scripts go through the route.
    await loginPage.goto();

    // No explicit waits: fill() waits until the app has rendered the form.
    await loginPage.login(USERS.standard, PASSWORD);

    await expect(productsPage.title).toHaveText('Products');
    expect(delayedScripts).toBeGreaterThan(0);
  });
});
