# Selenium vs Playwright — measured comparison

Same application (saucedemo.com), same 8 scenarios, same machine. The Selenium side is
[test-automation-framework](https://github.com/demiremirhan/test-automation-framework)
(`ui-tests`); the Playwright side is this repository. Scenario mapping:
[`selenium-playwright-mapping.md`](selenium-playwright-mapping.md).

> **Status:** lines of code and setup are measured. Run time and failure rate are **pending**:
> run the commands under [How to reproduce](#how-to-reproduce), then paste the output of
> `node scripts/compare.mts report` into the tables marked _pending_.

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

### 3. Run time — _pending_

Median and 90th percentile per scenario over 20 runs, one test at a time.

| Scenario  | Selenium median | Selenium p90 | Playwright median | Playwright p90 |
| --------- | --------------: | -----------: | ----------------: | -------------: |
| _pending_ |                 |              |                   |                |

### 4. Failure rate — _pending_

Failed runs out of 20 per scenario, no retries on either side.

## Method

- **Machine:** Huawei MateBook D16 (i7-12700H, 16 GB RAM), Windows, same network, no other
  heavy processes. Both suites run against the live saucedemo.com, back to back.
- **Serial execution:** Playwright with `--workers=1`; Selenium with JUnit's default sequential
  execution. Parallel speed-up is a separate question (see Caveats).
- **20 runs:** Playwright in one invocation with `--repeat-each=20`; Selenium as 20 Maven
  invocations. Per-test durations come from the JSON reporter and the Surefire XML reports.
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
   (browser start and stop). Playwright's test duration includes test-scoped fixtures (context,
   page); the browser launch is worker-scoped and lands on the first test of the worker. The p90
   column catches that outlier.
4. **Grid vs local.** Selenium drives Chrome inside a container through HTTP; Playwright drives a
   local Chromium. Viewports differ (1920×1080 vs 1280×720).
5. **Stricter assertions** on the Playwright side (mapping rows 1, 5, 6, 7) can only add
   failures, not hide them.
6. **Parallelism is not compared** here. Playwright runs files in parallel by default (about 3.6 s
   for the full suite on this machine with 9 workers); the Selenium suite would need JUnit
   parallel execution and more Grid nodes for a fair comparison.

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

Raw data: [`measurements/data/`](measurements/data/).
