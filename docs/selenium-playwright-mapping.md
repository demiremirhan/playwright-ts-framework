# Selenium ↔ Playwright mapping

Source: [test-automation-framework](https://github.com/demiremirhan/test-automation-framework),
module `ui-tests` (Java 21, Selenium 4.27, JUnit 5). Decisions behind the differences:
[ADR-0002](adr/0002-ui-parity-architecture.md).

## Scenarios

| #   | Selenium (JUnit 5)                                       | Playwright                                                   | What is checked — difference                                                                                                                          |
| --- | -------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `LoginTests.standardUserCanLogin`                        | `login.spec.ts` › standard user can log in successfully      | Title is "Products". **PW also checks** the URL `/inventory.html`.                                                                                    |
| 2   | `LoginTests.lockedOutUserSeesError`                      | `login.spec.ts` › locked-out user sees an error message      | Error contains "locked out". Same.                                                                                                                    |
| 3   | `LoginTests.invalidCredentialsShowError`                 | `login.spec.ts` › invalid credentials show an error message  | Error contains "do not match". Same.                                                                                                                  |
| 4   | `CartTests.addSingleItemToCart`                          | `cart.spec.ts` › add a single item and see the badge count   | Badge is 1. Same.                                                                                                                                     |
| 5   | `CartTests.addMultipleItemsAndVerifyCart`                | `cart.spec.ts` › add multiple items and verify cart contents | Badge 2, 2 items, both names. **PW is stricter:** names must appear in order (`toHaveText([...])`).                                                   |
| 6   | `CartTests.removeItemFromCart`                           | `cart.spec.ts` › remove an item from the cart                | 1 item left. **PW also checks** which item is left.                                                                                                   |
| 7   | `CheckoutTests.completeSingleItemCheckout`               | `checkout.spec.ts` › complete checkout for a single item     | Total, then "Thank you for your order!". **PW is stricter:** total must match `Total: $<n>.<nn>` (Selenium: contains `$`). Neither checks the amount. |
| 8   | `CheckoutTests.completeMultiItemCheckout`                | `checkout.spec.ts` › complete checkout with multiple items   | Completion header. Same.                                                                                                                              |
| A1  | `AccessibilityTests.loginPageHasNoCriticalViolations`    | `a11y.spec.ts` › login page has no critical violations       | WCAG 2.1 A/AA, fail on `critical`. Same.                                                                                                              |
| A2  | `AccessibilityTests.productsPageHasNoCriticalViolations` | `a11y.spec.ts` › products page has no critical violations    | Same.                                                                                                                                                 |
| A3  | `AccessibilityTests.cartPageHasNoCriticalViolations`     | `a11y.spec.ts` › cart page has no critical violations        | Same.                                                                                                                                                 |

### API (module `api-tests`, REST Assured → Playwright `request`)

| #   | Selenium suite (`ProductTests`)                | Playwright (`tests/api/products.spec.ts`)                       | Difference                                                      |
| --- | ---------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| P1  | `getSingleProduct_returnsValidFields`          | GET /products/1 returns a product with valid fields             | Same checks.                                                    |
| P2  | `getProduct_dataDriven` (3 rows, `@CsvSource`) | GET /products/{id} has category "…" (3 tests from a `for` loop) | Same data.                                                      |
| P3  | `getNonExistentProduct_returns404`             | GET /products/999999 returns 404                                | Same; no `try/catch` needed (Playwright does not throw on 4xx). |
| P4  | `pagination_respectsLimitAndSkip`              | GET /products?limit=5&skip=10 respects the paging parameters    | Same checks.                                                    |
| P5  | `search_returnsMatchingProducts`               | GET /products/search?q=phone returns matching products          | Same checks.                                                    |

Common contract (`SpecFactory.ok200()`: status 200, JSON, response time < 10 s) → `expectOkJson()`
helper plus a 10 s request `timeout`. Rate-limit pause (`Thread.sleep(500)`) → API project runs
in one worker (`fullyParallel: false`). Decisions: [ADR-0003](adr/0003-api-tests-and-ci.md).

Not ported: `GridConnectionTest` (infrastructure smoke test for Selenium Grid, no Playwright equivalent needed).

## Building blocks

| Concern           | Selenium                                                            | Playwright                                                                       |
| ----------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Test runner       | JUnit 5 (`@Test`, `@DisplayName`)                                   | Playwright Test (`test()`, `test.describe()`)                                    |
| Browser lifecycle | `DriverFactory` (`ThreadLocal<WebDriver>`, `RemoteWebDriver`, Grid) | Built in (`page` fixture, one browser context per test)                          |
| Setup / teardown  | `BaseTest` `@BeforeEach` / `@AfterEach`                             | Fixtures in `fixtures/test.ts` (`test.extend`)                                   |
| Login helper      | `BaseTest.loginAsStandardUser()` (UI login in every test)           | `setup` project + `storageState` (cart, checkout, a11y); UI login in login specs |
| Waiting           | `BasePage` explicit waits **and** a 10 s implicit wait              | Auto-waiting locators and web-first assertions                                   |
| Page objects      | `BasePage` subclasses, fluent (actions return the next page)        | Plain classes, no base class, actions return `void`                              |
| Locators          | `By.id`, `By.className`, `By.cssSelector`                           | `getByRole`, `getByPlaceholder`, `getByTestId` (`data-test`)                     |
| Product lookup    | Id built from the name (`add-to-cart-sauce-labs-backpack`)          | Visible name (`'Sauce Labs Backpack'`)                                           |
| Assertions        | `assertEquals` / `assertTrue` on values read once                   | Web-first `expect(locator)` (retries until timeout)                              |
| Test data         | String literals in tests                                            | `test-data/users.ts`, `test-data/products.ts`                                    |
| Reporting         | Allure (`@Epic`, `@Feature`, `@Severity`, `@Step`, attachments)     | HTML reporter + Trace Viewer; JSON reporter for measurements                     |
| Accessibility     | `axe-core/selenium` 4.14.0, `AxeBuilder().withTags(...)`            | `@axe-core/playwright` 4.14.1, `makeAxeBuilder` fixture                          |
| Browser setup     | Remote Chrome on Grid, headless, 1920×1080                          | Local Chromium, headless, `Desktop Chrome` device (1280×720)                     |

## Notes for the phase 3 comparison

- **Login method differs** for cart, checkout and the logged-in a11y checks (UI login vs
  `storageState`). Measure both sides with the same method, or report the difference.
- **Execution environment differs** (remote Grid vs local browser, different viewport). Run both
  locally with the same viewport, or state it.
- **Stricter assertions** in rows 1, 5, 6 and 7 can make Playwright fail where Selenium passes;
  this is intentional and must not be read as flakiness.
