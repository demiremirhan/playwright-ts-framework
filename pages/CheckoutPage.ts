import { expect, type Locator, type Page } from '@playwright/test';
import { repeatUntil } from './actions';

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

  async finish(): Promise<void> {
    await this.finishButton.click();
  }

  /** Fills an input and repeats until the value sticks (WebKit, docs/flaky-tests.md F-001). */
  private async fillAndConfirm(input: Locator, value: string): Promise<void> {
    await repeatUntil(
      `fill ${value}`,
      () => input.fill(value),
      () => expect(input).toHaveValue(value, { timeout: 1_000 }),
    );
  }
}
