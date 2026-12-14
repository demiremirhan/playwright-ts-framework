import { test, expect } from '../fixtures/test';
import { PASSWORD, USERS } from '../test-data/users';

const BACKPACK = 'Sauce Labs Backpack';
const BIKE_LIGHT = 'Sauce Labs Bike Light';

test.describe('Shopping cart', () => {
  test('add a single item and see the badge count', async ({ loginPage, productsPage }) => {
    await loginPage.login(USERS.standard, PASSWORD);

    await productsPage.addToCart(BACKPACK);

    await expect(productsPage.cartBadge).toHaveText('1');
  });

  test('add multiple items and verify cart contents', async ({
    loginPage,
    productsPage,
    cartPage,
  }) => {
    await loginPage.login(USERS.standard, PASSWORD);

    await productsPage.addToCart(BACKPACK);
    await productsPage.addToCart(BIKE_LIGHT);
    await expect(productsPage.cartBadge).toHaveText('2');

    await productsPage.openCart();
    await expect(cartPage.items).toHaveCount(2);
    await expect(cartPage.itemNames).toHaveText([BACKPACK, BIKE_LIGHT]);
  });

  test('remove an item from the cart', async ({ loginPage, productsPage, cartPage }) => {
    await loginPage.login(USERS.standard, PASSWORD);
    await productsPage.addToCart(BACKPACK);
    await productsPage.addToCart(BIKE_LIGHT);
    await productsPage.openCart();

    await cartPage.removeItem(BACKPACK);

    await expect(cartPage.items).toHaveCount(1);
    await expect(cartPage.itemNames).toHaveText([BIKE_LIGHT]);
  });
});
