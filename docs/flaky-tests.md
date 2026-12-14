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
