# Selenium vs Playwright — measured comparison

Same application (saucedemo.com), same 8 scenarios, same machine. The Selenium side is
[test-automation-framework](https://github.com/demiremirhan/test-automation-framework)
(`ui-tests`); the Playwright side is this repository. Scenario mapping:
[`selenium-playwright-mapping.md`](selenium-playwright-mapping.md).

## Summary

- **Code:** the same 8 scenarios take **31 % fewer lines** (409 → 284), mainly because waiting
  code and driver lifecycle disappear.
- **Run time:** in one session with both suites run back to back, the sum of per-scenario
  medians was **12.3 s (Selenium) vs 6.2 s (Playwright), about 2×**. Treat this as one session
  on a live website, not as a general speed claim: the same Playwright run 20 minutes later
  was 26 % faster on its own (see [Caveat 7](#caveats--read-before-quoting-a-number)).
- **Stability:** **0 failures in 320 runs** (8 scenarios × 20 runs × 2 tools, Chromium, no
  retries).
- **What the measurement itself taught:** a per-JVM warm-up that always lands on the same
  Selenium test and therefore inflates that scenario's median (≈ 2.5 s), and a session-to-session
  spread larger than the spread inside a session. Both are described below so the numbers are not
  quoted without them.

## Results

### 1. Lines of code

Non-blank, non-comment lines (`node scripts/compare.mts loc`, 2026-12-14). Imports and
annotations count as code on both sides.

| Part                     | Selenium (Java) | Playwright (TS) | Files                                                                    |
| ------------------------ | --------------: | --------------: | ------------------------------------------------------------------------ |
| Page objects             |             174 |             102 | 5 classes incl. `BasePage` vs 4 classes                                  |
| Tests                    |             123 |              78 | `LoginTests`, `CartTests`, `CheckoutTests` vs 3 spec files               |
| Setup and infrastructure |             112 |              93 | `BaseTest`, `DriverFactory`, config vs fixtures, auth setup, config file |
| Test data                |               0 |              11 | inline literals vs `test-data/`                                          |
| **Total**                |         **409** |         **284** | **−31 %**                                                                |

Where the difference comes from:

- **Waiting code disappears.** `BasePage` (explicit waits around `find`, `click`, `type`) has no
  Playwright counterpart; locators wait by themselves.
- **No driver lifecycle.** `DriverFactory` (`ThreadLocal`, `RemoteWebDriver`, `quit()`) is replaced
  by the built-in `page` fixture.
- **Getter methods disappear.** Selenium page objects read values (`getTitle()`,
  `getCartBadgeCount()`) so tests can assert them; Playwright page objects expose locators and
  tests assert them directly with `expect(locator)`.
- Playwright's infrastructure count is **slightly inflated**: `fixtures/test.ts`
  and `playwright.config.ts` also serve the accessibility, API and visual projects. Selenium's
  Allure annotations (`@Epic`, `@Feature`, `@Severity`, `@Step`) add roughly 30 lines that have
  no counterpart here.

### 2. Setup

| Step                           | Selenium                                                                      | Playwright                               |
| ------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------- |
| Runtime                        | JDK 21 + Maven 3.9                                                            | Node 24                                  |
| Browser                        | Selenium Grid: hub + Chrome node (2 Docker containers)                        | `npx playwright install chromium`        |
| Browser/driver versions        | Pinned by the Grid image tag (4.27.0)                                         | Pinned by the `@playwright/test` version |
| Start a run                    | `docker compose --profile ui up -d selenium-hub chrome-node`, then `mvn test` | `npm test`                               |
| Prerequisites on a dev machine | JDK, Maven, Docker                                                            | Node                                     |

Selenium can also run without Grid (local `ChromeDriver` via Selenium Manager); the suite uses
`RemoteWebDriver` only, so Grid is part of its setup as it stands.

### 3. Run time

Session A, 2026-12-15: Playwright 20 runs, then Selenium 20 runs, back to back. Median and
90th percentile per scenario, one test at a time.

| Scenario                                   | Selenium median | Selenium p90 | Playwright median | Playwright p90 |
| ------------------------------------------ | --------------: | -----------: | ----------------: | -------------: |
| `LoginTests.standardUserCanLogin`          |          955 ms |      1122 ms |            581 ms |         700 ms |
| `LoginTests.lockedOutUserSeesError`        |          917 ms |      1131 ms |            522 ms |         680 ms |
| `LoginTests.invalidCredentialsShowError`   |          929 ms |      1055 ms |            510 ms |         584 ms |
| `CartTests.addSingleItemToCart`            |         1053 ms |      1232 ms |            817 ms |         923 ms |
| `CartTests.addMultipleItemsAndVerifyCart`  |       3455 ms ¹ |      4016 ms |            786 ms |         856 ms |
| `CartTests.removeItemFromCart`             |         1306 ms |      1424 ms |            853 ms |         912 ms |
| `CheckoutTests.completeSingleItemCheckout` |         1792 ms |      2208 ms |           1044 ms |        1119 ms |
| `CheckoutTests.completeMultiItemCheckout`  |         1873 ms |      2051 ms |           1091 ms |        1173 ms |
| **Sum of medians**                         |    **12280 ms** |              |       **6204 ms** |                |

- **Ratio:** 12280 / 6204 ≈ **2.0×**. Without the scenario marked ¹ it is 8825 / 5418 ≈
  **1.6×**. Both numbers are given because ¹ is mostly JVM warm-up, not the scenario.
- **¹ First test of every JVM.** Surefire runs `CartTests` first and this method first inside it,
  so it is the first test in each of the 20 Maven invocations. Its Allure steps add up to ≈ 0.9 s
  of a ≈ 3.4 s test; the remaining ≈ 2.5 s are not in any step and appear only in this test. It
  is a real cost of every `mvn test` invocation, but it belongs to the run, not to the scenario.
- **Per invocation:** a Selenium run of the 8 scenarios took 25.5 s (median, including Maven
  compile and JVM start). Playwright ran all 160 tests in one invocation (163 s), so its
  start-up is not comparable per run.
- **One Playwright outlier:** `removeItemFromCart` took 14.4 s once (median 853 ms) and passed.
  Session A did not record `repeatUntil` retries yet, so the cause is **unexplained**. Session B
  (below), with retries recorded, had 0 retries and no outlier in 160 runs.
- **Session B, same evening, Playwright only:** sum of medians 4588 ms (−26 % against session A),
  0 retries in 160 runs. Selenium was not re-run, so B is not paired and is not used for the
  ratio.

Raw data and the printed reports: [`measurements/data/`](measurements/data/).

### 4. Failure rate

Session A: **0 / 160** failed runs for Selenium and **0 / 160** for Playwright (every scenario
0 / 20), no retries on either side. Session B: 0 / 160 for Playwright.

This is Chromium only. The two flaky tests found in phase 3 (F-001, F-002 in
[`flaky-tests.md`](flaky-tests.md)) are WebKit-specific, so this result neither confirms nor
contradicts them.

## Method

- **Machine:** Huawei MateBook D16 (i7-12700H, 16 GB RAM), Windows, same network, no other
  heavy processes. Both suites run against the live saucedemo.com, back to back.
- **Serial execution:** Playwright with `--workers=1`; Selenium with JUnit's default sequential
  execution. Parallel speed-up is a separate question (see Caveats).
- **20 runs:** Playwright in one invocation with `--repeat-each=20`; Selenium as 20 Maven
  invocations. Per-test durations come from the JSON reporter and the Surefire XML reports.
- **Grid readiness:** the script waits for the Grid's `ready: true`, not just HTTP 200 from
  `/status`, so a Chrome node that has not registered yet cannot be counted as failed tests.
- **Sessions:** session A (Playwright, then Selenium, ≈ 22:55–23:07) is the paired session used
  in the tables; session B (Playwright only, ≈ 23:18) is used only to show the spread between
  sessions.
- **No retries:** Playwright `retries` is 0 locally; Surefire has no rerun configured.
- **Statistics:** median (robust against single slow network calls) and p90 (the tail that makes
  a suite feel slow).

## Caveats — read before quoting a number

1. **Login method differs** for the cart and checkout scenarios. Selenium logs in through the UI
   in every test; Playwright reuses a saved session (`storageState`). The separate measurement
   [`2026-12-14-storagestate.md`](measurements/2026-12-14-storagestate.md) found no per-test gain
   on saucedemo (±35 ms, within noise) because its login is client-side, so this does not
   explain a large difference. The one-off setup test (~350 ms) is not part of the per-test
   numbers.
2. **Browser lifecycle differs by design.** Selenium starts a new remote browser for every test
   (`DriverFactory.quit()` in `@AfterEach`); Playwright keeps one browser per worker and creates
   a new browser context per test. Part of the time difference is this architecture — which is
   a real property of the tools, but should be named as the reason.
3. **Where the time is measured.** Surefire's test time includes `@BeforeEach`/`@AfterEach`
   (browser start and stop); it matches Allure's test time to within a few milliseconds.
   Playwright's test duration includes test-scoped fixtures (context, page); the browser launch is
   worker-scoped and lands on the first test of the single worker — one sample out of 160, which
   neither median nor p90 sees. The Selenium warm-up is different: it lands on the same scenario in
   all 20 invocations and therefore **is** in that scenario's median (row ¹ in section 3).
4. **Grid vs local.** Selenium drives Chrome inside a container through HTTP; Playwright drives a
   local Chromium. Viewports differ (1920×1080 vs 1280×720).
5. **Stricter assertions** on the Playwright side (mapping rows 1, 5, 6, 7) can only add
   failures, not hide them.
6. **Parallelism is not compared** here. Playwright runs files in parallel by default (3.6 s for
   the 10 tests of phase 1 with 9 workers); the Selenium suite would need JUnit
   parallel execution and more Grid nodes for a fair comparison.
7. **Session-to-session spread is larger than the spread inside a session.** The same Playwright
   run took 6.2 s (session A) and 4.6 s (session B) as a sum of medians, 20 minutes apart, with no
   code change. The suites run against the live saucedemo.com over the home network, so a ratio
   is only meaningful within one paired session, and one session is a single data point. A
   stronger design would interleave several Playwright/Selenium rounds; for this portfolio the
   single paired session is reported with that limit stated.

## How to reproduce

From the Playwright repository root, with both repositories side by side in the same folder:

```bash
# Lines of code
node scripts/compare.mts loc ../test-automation-framework

# Playwright: 8 scenarios × 20 runs, one worker
node scripts/compare.mts playwright 20

# Selenium: start Grid in the Selenium repo first
#   cd ../test-automation-framework && docker compose --profile ui up -d selenium-hub chrome-node
node scripts/compare.mts selenium ../test-automation-framework 20

# Tables for sections 3 and 4
node scripts/compare.mts report
```

Raw data: [`measurements/data/`](measurements/data/) (one folder per session).
