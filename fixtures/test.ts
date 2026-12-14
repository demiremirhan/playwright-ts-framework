import AxeBuilder from '@axe-core/playwright';
import { test as base } from '@playwright/test';
import { ProductsApi } from '../api/ProductsApi';
import { CartPage } from '../pages/CartPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { LoginPage } from '../pages/LoginPage';
import { ProductsPage } from '../pages/ProductsPage';

type PageFixtures = {
  /** LoginPage, already navigated to the login screen (entry point). */
  loginPage: LoginPage;
  /** ProductsPage object only; no navigation (reached via login). */
  productsPage: ProductsPage;
  /** CartPage object only; no navigation (reached via the cart link). */
  cartPage: CartPage;
  /** CheckoutPage object only; no navigation (reached via the cart). */
  checkoutPage: CheckoutPage;
  /** Returns a fresh axe-core scanner for the current page, limited to WCAG_TAGS. */
  makeAxeBuilder: () => AxeBuilder;
  /** DummyJSON products client on top of the built-in `request` fixture (no browser). */
  productsApi: ProductsApi;
};

/** WCAG 2.0 + 2.1, Level A and AA (BFSG / EN 301 549 baseline). */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

export const test = base.extend<PageFixtures>({
  loginPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await use(loginPage);
  },
  productsPage: async ({ page }, use) => {
    await use(new ProductsPage(page));
  },
  cartPage: async ({ page }, use) => {
    await use(new CartPage(page));
  },
  checkoutPage: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },
  makeAxeBuilder: async ({ page }, use) => {
    await use(() => new AxeBuilder({ page }).withTags(WCAG_TAGS));
  },
  productsApi: async ({ request }, use) => {
    await use(new ProductsApi(request));
  },
});

export { expect } from '@playwright/test';
