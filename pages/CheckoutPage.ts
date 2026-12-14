import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Checkout flow: information (step one), overview (step two) and completion.
 * One class for the whole flow, mirroring the Selenium suite.
 */
export class CheckoutPage {
  // Step one: customer information
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly postalCodeInput: Locator;
  readonly continueButton: Locator;

  // Step two: overview
  readonly totalLabel: Locator;
  readonly finishButton: Locator;

  // Completion
  readonly completeHeader: Locator;

  constructor(page: Page) {
    this.firstNameInput = page.getByPlaceholder('First Name');
    this.lastNameInput = page.getByPlaceholder('Last Name');
    this.postalCodeInput = page.getByPlaceholder('Zip/Postal Code');
    this.continueButton = page.getByRole('button', { name: 'Continue' });
    this.totalLabel = page.getByTestId('total-label');
    this.finishButton = page.getByRole('button', { name: 'Finish' });
    this.completeHeader = page.getByTestId('complete-header');
  }

  async fillInformation(firstName: string, lastName: string, postalCode: string): Promise<void> {
    await this.fillAndConfirm(this.firstNameInput, firstName);
    await this.fillAndConfirm(this.lastNameInput, lastName);
    await this.fillAndConfirm(this.postalCodeInput, postalCode);
    await this.continueButton.click();
  }

  /**
   * Fills an input and retries until the value sticks. On WebKit the form can re-render right
   * after it appears and drop a value that was typed too early (docs/flaky-tests.md, F-001).
   * This guards the action's precondition; the business assertions stay in the specs.
   */
  private async fillAndConfirm(input: Locator, value: string): Promise<void> {
    await expect(async () => {
      await input.fill(value);
      await expect(input).toHaveValue(value, { timeout: 1_000 });
    }).toPass({ timeout: 10_000 });
  }

  async finish(): Promise<void> {
    await this.finishButton.click();
  }
}
