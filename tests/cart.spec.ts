import { test, expect } from '../fixtures/test';
import { STANDARD_USER_STATE } from '../fixtures/auth';
import { PRODUCTS } from '../test-data/products';

const { backpack: BACKPACK, bikeLight: BIKE_LIGHT } = PRODUCTS;

test.describe('Shopping cart', () => {
  test.use({ storageState: STANDARD_USER_STATE });

  test('add a single item and see the badge count', async ({ productsPage }) => {
    await productsPage.goto();

    await productsPage.addToCart(BACKPACK);

    await expect(productsPage.cartBadge).toHaveText('1');
  });

  test('add multiple items and verify cart contents', async ({ productsPage, cartPage }) => {
    await productsPage.goto();

    await productsPage.addToCart(BACKPACK);
    await productsPage.addToCart(BIKE_LIGHT);
    await expect(productsPage.cartBadge).toHaveText('2');

    await productsPage.openCart();
    await expect(cartPage.items).toHaveCount(2);
    await expect(cartPage.itemNames).toHaveText([BACKPACK, BIKE_LIGHT]);
  });

  test('remove an item from the cart', async ({ productsPage, cartPage }) => {
    await productsPage.goto();
    await productsPage.addToCart(BACKPACK);
    await productsPage.addToCart(BIKE_LIGHT);
    await productsPage.openCart();

    await cartPage.removeItem(BACKPACK);

    await expect(cartPage.items).toHaveCount(1);
    await expect(cartPage.itemNames).toHaveText([BIKE_LIGHT]);
  });
});
