# ADR-0002: UI test architecture for the Selenium parity port

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Phase 1 ports the UI part of the Selenium + Java suite
([test-automation-framework](https://github.com/demiremirhan/test-automation-framework), module
`ui-tests`) to Playwright: 8 functional scenarios (login 3, cart 3, checkout 2) plus 3 axe-core
accessibility checks. The port has two goals that pull in different directions:

1. **Parity** — the same scenarios with the same intent, so that phase 3 can compare the two
   stacks fairly.
2. **Idiomatic Playwright** — not a line-by-line translation of Selenium patterns that Playwright
   makes unnecessary.

The rule used throughout: keep **what** is tested identical, let **how** it is written follow
Playwright. Every deviation in what is checked is listed in
[`docs/selenium-playwright-mapping.md`](../selenium-playwright-mapping.md).

## Decisions

### 1. Plain Playwright Test, no BDD layer

- **Alternatives:** playwright-bdd or Cucumber.js with Gherkin feature files.
- **Why:** the Selenium suite is plain JUnit 5 without Cucumber. A BDD layer on one side only
  would break the 1:1 mapping, add its own overhead to the measurements, and add an extra
  indirection (step definitions) to the healer experiment in phase 4.
- **Revisit when:** non-developers write or review scenarios, or the source suite uses Gherkin.

### 2. Page objects without a base class and without fluent chaining

- Page objects live in `pages/`, expose `Locator`s and actions, and contain **no assertions**.
  Assertions stay in the specs as web-first `expect` calls.
- **No `BasePage`:** in Selenium, `BasePage` exists to wrap `WebDriverWait` around `find`,
  `click` and `type`. Playwright locators auto-wait for actionability, so this layer would be
  empty.
- **No fluent chaining** (`loginAs()` returning `ProductsPage`): it ties navigation to return
  types and needs separate methods for success and failure (`loginAs` vs `loginExpectingError`).
  Page objects come from fixtures instead (decision 3), so one `login()` serves both cases.
- **Alternatives:** keep `BasePage` for shared helpers; return the next page object from actions.
- **Revisit when:** several pages share real behaviour (e.g. a common header component) — then
  extract a component object, not a base class.

### 3. Page objects provided by fixtures (`test.extend`)

- `fixtures/test.ts` extends the Playwright `test` with one fixture per page object. Specs
  import `test` and `expect` from there.
- `loginPage` also navigates to the login screen (it is the entry point); the other fixtures only
  construct the object, because those pages are reached through the UI or `goto()`.
- **Selenium equivalent:** `BaseTest` with `@BeforeEach`/`@AfterEach` and `new XxxPage(driver)` in
  each test. Fixtures are lazy (created only if a test asks for them) and composable, and the
  browser lifecycle (`DriverFactory`, `ThreadLocal`, `quit()`) is handled by Playwright.

### 4. Locator priority: role → placeholder → test id

- `getByRole` / `getByPlaceholder` first, because they match what the user sees and fail when
  accessibility regresses; `getByTestId` (with `testIdAttribute: 'data-test'`) when no
  user-facing locator is stable.
- Products are found by their **visible name** (`filter({ hasText })`) instead of an id built
  from the name (`"add-to-cart-" + name.toLowerCase()…`).
- **Selenium equivalent:** `By.id` and `By.className`. These are kept out because ids and CSS
  classes are implementation details.

### 5. Logged-in session via `storageState`, opt-in per file

- A `setup` project (`tests/auth.setup.ts`) logs in once and saves the session; cart, checkout
  and the logged-in accessibility checks opt in with `test.use({ storageState })`. Login specs
  keep the UI login.
- **Why:** failure isolation — a broken login fails the login specs only, not every test.
  It is **not** kept for speed: on saucedemo the gain is within noise because login is
  client-side (see [`docs/measurements/2026-12-14-storagestate.md`](../measurements/2026-12-14-storagestate.md)).
- **Alternatives:** UI login in every test (Selenium's `loginAsStandardUser()`); a global
  `storageState` in the config.
- **Constraint for phase 3:** the comparison must use the same login method on both sides, or
  state the difference explicitly.

### 6. One `CheckoutPage` for the whole flow

- Steps one, two and the completion screen stay in one class, as in Selenium.
- **Alternative:** three classes (information, overview, complete) — cleaner, but it breaks the
  1:1 mapping for no benefit at this size.
- **Revisit when:** checkout gains more scenarios or the steps get their own behaviour.

### 7. Test data in typed modules

- `test-data/users.ts` and `test-data/products.ts` hold credentials and visible product names
  as `as const` objects. Selenium inlines these as string literals in the tests.

### 8. Accessibility checks with `@axe-core/playwright`, same policy as Selenium

- WCAG 2.0/2.1 A + AA tags; every violation is attached to the report (`testInfo.attach`,
  Selenium: `Allure.addAttachment`); only `critical` violations fail the test; a sanity check
  fails the test if axe ran no rules at all.
- The `AxeBuilder` is provided by a `makeAxeBuilder` fixture with the tags preset (the pattern
  recommended by the Playwright documentation).
- axe-core 4.14.1 vs 4.14.0 in the Selenium suite — same rule set.

## Consequences

- 11 tests (8 functional + 3 accessibility) plus 1 setup test; all pass on Chromium.
- Some Playwright assertions are **stricter** than their Selenium counterparts (order of cart
  items, exact total format, URL after login). These are listed in the mapping document and
  must be considered when comparing failure rates in phase 3.
- Playwright actions are not wrapped in `test.step`, so the HTML report shows individual actions
  rather than named business steps (Selenium: Allure `@Step`). Revisit if reports are read by
  non-developers.
