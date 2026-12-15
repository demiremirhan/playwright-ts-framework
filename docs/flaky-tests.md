# Flaky tests

Policy: [ADR-0004](adr/0004-mocking-visual-flaky.md), section 3. Every test that passed only on
retry in CI, or failed once in a local `--repeat-each` run, gets an entry here.

## F-001 — WebKit: first checkout field loses its value

- **Found:** 2026-12-14, local run `npx playwright test --repeat-each=5` (216 tests, 1 failure)
- **Test:** `checkout.spec.ts` › complete checkout for a single item — WebKit only, 1 of 5 runs
- **Symptom:** the overview page never appeared; the page snapshot showed
  "Error: First Name is required" with Last Name and Zip filled.
- **Likely cause:** the first field was filled as soon as it appeared; on WebKit the form re-rendered
  right after and dropped the value. The later fields were filled after that and kept theirs.
  The application behaves correctly for a user — a person cannot type within milliseconds of
  the page appearing — so this is a test-timing issue, not a product bug.
- **Fix:** `CheckoutPage.fillAndConfirm()` fills each field and retries until the value sticks
  (`expect(...).toPass()`), instead of a fixed wait.
- **Rejected:** `waitForTimeout()` (slow, still racy); `retries` alone (hides the cause);
  checking only the first field (the same race can hit any field on a slower machine).
- **Verification:** `npx playwright test tests/checkout.spec.ts --project=webkit --repeat-each=20`

**Follow-up (2026-12-14):** the same `--repeat-each=5` run in all browsers passed the checkout
specs 10/10 on WebKit. The helper was later generalised to `pages/actions.ts` (`repeatUntil`),
see F-002.

## F-002 — WebKit: "Remove" click on the cart page has no effect

- **Found:** 2026-12-14, local run `--repeat-each=5`, all browsers (246 tests, 1 failure)
- **Test:** `cart.spec.ts` › remove an item from the cart — WebKit only, 1 of 5 runs
- **Symptom:** after clicking "Remove" for the backpack the cart still listed both items; the
  page snapshot showed the button enabled and the badge at 2.
- **Likely cause:** same family as F-001 — on WebKit, an interaction made immediately after a
  client-side page change (here: cart icon → cart page) can be lost while the page re-renders.
  Not reproduced on Chromium or Firefox (70/70 runs each).
- **Fix:** `pages/actions.ts` → `repeatUntil(action, effect)`: click, check that **the clicked item**
  is gone, repeat if not. Checking the specific item keeps the test strict: an app that removes
  the wrong item still fails.
- **Guard against hiding bugs:** whenever more than one attempt was needed, the test gets an
  `action-retried` annotation in the HTML report. A product bug of the kind "the button only
  works on the second click" would therefore stay visible. Review annotations when a phase is
  closed.
- **Verification:** `npx playwright test tests/cart.spec.ts tests/checkout.spec.ts --project=webkit --repeat-each=20`

**Verification run (2026-12-15):** `--repeat-each=5`, Chromium + Firefox + WebKit + API, 246/246
passed, **0** `action-retried` annotations. The flake did not occur in this run, so the run shows
that the workaround breaks nothing — not yet that it fixes F-002. Keep watching for
`action-retried` annotations in CI reports.
