import type AxeBuilder from '@axe-core/playwright';
import type { TestInfo } from '@playwright/test';
import { test, expect } from '../fixtures/test';
import { STANDARD_USER_STATE } from '../fixtures/auth';
import { PRODUCTS } from '../test-data/products';

type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>;

/**
 * Scans the current page and attaches every violation to the HTML report.
 * Only "critical" violations fail the test (same policy as the Selenium suite).
 */
async function scan(makeAxeBuilder: () => AxeBuilder, testInfo: TestInfo, pageName: string) {
  const results: AxeResults = await makeAxeBuilder().analyze();
  const { violations, passes } = results;
  const checked = passes.length + violations.length;

  const details = violations.length
    ? violations
        .map(
          (r) =>
            `[${r.impact ?? 'n/a'}] ${r.id} - ${r.help} (${r.nodes.length} element(s))\n    ${r.helpUrl}`,
        )
        .join('\n')
    : 'No violations found.';
  const report = `Rules checked: ${checked} (passed: ${passes.length}, violated: ${violations.length})\n\n${details}`;

  await testInfo.attach(`${pageName} - axe-core violations`, {
    body: report,
    contentType: 'text/plain',
  });

  const critical = violations.filter((r) => r.impact === 'critical').map((r) => r.id);
  return { checked, critical, report };
}

test.describe('Accessibility (WCAG 2.1 AA)', () => {
  test('login page has no critical violations', async ({ loginPage, makeAxeBuilder }, testInfo) => {
    await expect(loginPage.loginButton).toBeVisible();

    const { checked, critical, report } = await scan(makeAxeBuilder, testInfo, 'Login page');

    expect(checked, 'axe-core ran no rules - check WCAG_TAGS').toBeGreaterThan(0);
    expect(critical, report).toEqual([]);
  });

  test.describe('logged in', () => {
    test.use({ storageState: STANDARD_USER_STATE });

    test('products page has no critical violations', async ({
      productsPage,
      makeAxeBuilder,
    }, testInfo) => {
      await productsPage.goto();
      await expect(productsPage.title).toHaveText('Products');

      const { checked, critical, report } = await scan(makeAxeBuilder, testInfo, 'Products page');

      expect(checked, 'axe-core ran no rules - check WCAG_TAGS').toBeGreaterThan(0);
      expect(critical, report).toEqual([]);
    });

    test('cart page has no critical violations', async ({
      productsPage,
      cartPage,
      makeAxeBuilder,
    }, testInfo) => {
      await productsPage.goto();
      await productsPage.addToCart(PRODUCTS.backpack);
      await productsPage.openCart();
      await expect(cartPage.items).toHaveCount(1);

      const { checked, critical, report } = await scan(makeAxeBuilder, testInfo, 'Cart page');

      expect(checked, 'axe-core ran no rules - check WCAG_TAGS').toBeGreaterThan(0);
      expect(critical, report).toEqual([]);
    });
  });
});
