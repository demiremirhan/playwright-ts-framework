import { test, expect } from '../fixtures/test';
import { STANDARD_USER_STATE } from '../fixtures/auth';
import { PRODUCTS } from '../test-data/products';

const ORDER_COMPLETE = 'Thank you for your order!';

test.describe('Checkout', () => {
  test.use({ storageState: STANDARD_USER_STATE });

  test('complete checkout for a single item', async ({ productsPage, cartPage, checkoutPage }) => {
    await productsPage.goto();
    await productsPage.addToCart(PRODUCTS.backpack);
    await productsPage.openCart();
    await cartPage.checkout();

    await checkoutPage.fillInformation('Emirhan', 'Demir', '42103');
    await expect(checkoutPage.totalLabel).toHaveText(/^Total: \$\d+\.\d{2}$/);

    await checkoutPage.finish();
    await expect(checkoutPage.completeHeader).toHaveText(ORDER_COMPLETE);
  });

  test('complete checkout with multiple items', async ({
    productsPage,
    cartPage,
    checkoutPage,
  }) => {
    await productsPage.goto();
    await productsPage.addToCart(PRODUCTS.backpack);
    await productsPage.addToCart(PRODUCTS.boltTShirt);
    await productsPage.openCart();
    await cartPage.checkout();

    await checkoutPage.fillInformation('Test', 'User', '10001');
    await checkoutPage.finish();

    await expect(checkoutPage.completeHeader).toHaveText(ORDER_COMPLETE);
  });
});
