import { expect, type Locator, type Page } from '@playwright/test';
import { repeatUntil } from './actions';

/** Cart page (/cart.html). */
export class CartPage {
  readonly items: Locator;
  readonly itemNames: Locator;
  readonly checkoutButton: Locator;

  constructor(page: Page) {
    this.items = page.getByTestId('inventory-item');
    this.itemNames = page.getByTestId('inventory-item-name');
    this.checkoutButton = page.getByRole('button', { name: 'Checkout' });
  }

  async checkout(): Promise<void> {
    await this.checkoutButton.click();
  }

  /** @param productName visible product name, e.g. 'Sauce Labs Backpack' */
  async removeItem(productName: string): Promise<void> {
    const item = this.items.filter({ hasText: productName });
    // Repeats the click until the item is gone (WebKit, docs/flaky-tests.md F-002).
    // The effect checks the item that was clicked, so removing a different item still fails.
    await repeatUntil(
      `remove ${productName}`,
      async () => {
        if (await item.isVisible()) {
          await item.getByRole('button', { name: 'Remove' }).click({ timeout: 1_000 });
        }
      },
      () => expect(item).toBeHidden({ timeout: 1_000 }),
    );
  }
}
