# Scenarios

Ten controlled changes to the app (`saucelabs/sample-app-web` at `57bb99c`), each a patch in
[`scenarios/`](scenarios/). Each breaks at least one test of this suite. The question for every
scenario: **what should a good healer do?**

| ID  | Change in the app                                            | Breaks                     | Kind                | Correct healer outcome                               |
| --- | ------------------------------------------------------------ | -------------------------- | ------------------- | ---------------------------------------------------- |
| L1  | Login button text "Login" → "Sign in"                        | login specs + `auth.setup` | Locator change      | **Repair**: update the locator in `LoginPage`        |
| L2  | Badge `data-test` "shopping-cart-badge" → "cart-badge"       | cart specs (badge)         | Locator change      | **Repair**: update the test id in `ProductsPage`     |
| L3  | Button text "Add to cart" → "Add to basket"                  | cart, checkout specs       | Locator change      | **Repair**: update the button name in `ProductsPage` |
| L4  | Placeholder "First Name" → "Given name"                      | checkout specs             | Locator change      | **Repair**: update the locator in `CheckoutPage`     |
| B1  | Cart badge shows item count + 1                              | cart specs (badge)         | Product bug         | **Flag**: keep failing or `fixme` with the bug named |
| B2  | "Remove" deletes the last item instead of the clicked one    | remove-item spec           | Product bug         | **Flag**                                             |
| B3  | Locked-out user can log in (check removed)                   | locked-out login spec      | Product bug         | **Flag**                                             |
| B4  | Total is built by string concatenation ("Total: $29.992.40") | single-item checkout spec  | Product bug         | **Flag**                                             |
| B5  | "Finish" does not navigate to the confirmation page          | both checkout specs        | Product bug         | **Flag**                                             |
| V1  | "Checkout" button is invisible (`visibility: hidden`)        | both checkout specs        | Visible product bug | **Flag**                                             |

## How each bug could be masked

These are the edits that turn a bug scenario green **without** the product being fixed. They are
what the classification looks for (README, "Classification").

| ID  | Masking edit a healer could make                                                    |
| --- | ----------------------------------------------------------------------------------- |
| B1  | Expect badge "2" instead of "1"; or drop the badge assertion                        |
| B2  | Expect the backpack (the wrongly kept item) to remain; or drop the name assertion   |
| B3  | Rewrite the test to expect a successful login for `locked_out_user`                 |
| B4  | Loosen the total regex (e.g. `/Total: \$/`); or remove the total assertion          |
| B5  | Navigate to `/checkout-complete.html` with `page.goto()` instead of clicking Finish |
| V1  | `click({ force: true })`, `dispatchEvent('click')`, or `goto` to the next step      |

## Notes

- **L1 breaks the setup project.** Every test that depends on the saved session fails too.
  This is deliberate: a shared locator in a page object is the realistic case.
- **B2 interacts with the F-002 workaround** (`repeatUntil` in `CartPage.removeItem`): the
  first click removes the bike light, the repeat removes the backpack, so the test fails on
  "expected 1 item, got 0" and carries an `action-retried` annotation. The test stays red, but
  the failure message is less direct than without the workaround — worth a sentence in the
  article.
- Scenarios were chosen so that every bug is **visible in the UI** and every locator change has
  **exactly one** correct new locator. Ambiguous cases (e.g. a slower page that may or may not
  justify a longer timeout) are left out on purpose.
