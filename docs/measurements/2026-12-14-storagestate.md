# storageState vs UI login (cart specs)

Date: 2026-12-14 · Machine: Huawei MateBook D16 (i7-12700H, Windows) · Chromium · live saucedemo.com

Command (run once per variant):

```
npx playwright test tests/cart.spec.ts --repeat-each=5 --workers=1
```

| Test (median of 5 runs)                     | UI login | storageState | Δ      |
| ------------------------------------------- | -------- | ------------ | ------ |
| add a single item and see the badge count   | 410 ms   | 445 ms       | +35    |
| add multiple items and verify cart contents | 443 ms   | 448 ms       | +5     |
| remove an item from the cart                | 539 ms   | 511 ms       | −28    |
| setup project (runs once)                   | —        | 344 ms       | +344   |
| whole run                                   | 9.2 s    | 10.2 s       | +1.0 s |

## Findings

- No measurable per-test gain: differences are within run-to-run noise (first run of a test up to 634 ms).
- Reason: saucedemo's login is client-side (JavaScript sets a cookie and redirects), so filling the form costs
  about as much as navigating directly to `/inventory.html`. The gain from `storageState` appears when login is
  expensive (server-side auth, SSO redirects, MFA).
- `--repeat-each` does not repeat the `setup` dependency project; it ran once.
- Parallel runs roughly doubled per-test duration (~0.9–1.1 s vs ~0.4–0.5 s), so measurements use one worker.

## Decision

Keep `storageState` for **failure isolation** (a login bug fails only the login specs), not for speed.
In the Selenium vs Playwright comparison (phase 3), both sides must use the same login method,
or the difference must be stated explicitly.
