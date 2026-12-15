# playwright-ts-framework

[![CI](https://github.com/demiremirhan/playwright-ts-framework/actions/workflows/ci.yml/badge.svg)](https://github.com/demiremirhan/playwright-ts-framework/actions/workflows/ci.yml)

A Playwright + TypeScript port of my Selenium + Java test suite for
[saucedemo.com](https://www.saucedemo.com), with a measured comparison of both tools and an
experiment on whether Playwright's AI **healer** fixes broken tests or hides real bugs.

- **Latest test report:** <https://demiremirhan.github.io/playwright-ts-framework/>
- **Selenium original:** [test-automation-framework](https://github.com/demiremirhan/test-automation-framework)

## Highlights

- **1:1 parity** with the Selenium suite — 8 UI scenarios, 3 accessibility checks, 7 API cases —
  mapped test by test in [`docs/selenium-playwright-mapping.md`](docs/selenium-playwright-mapping.md).
- **31 % less code** for the same UI scenarios (409 → 284 lines), mostly because waiting code and
  driver lifecycle disappear; about **2× faster** in one paired measurement session with 0 failures
  in 320 runs, with the limits of that number stated:
  [`docs/selenium-vs-playwright.md`](docs/selenium-vs-playwright.md).
- **CI that fails when tests fail:** type check, lint and format gate; tests sharded across two
  runners; Firefox and WebKit in a separate job; merged HTML report with traces on GitHub Pages.
- **Beyond parity:** network failure and delay simulation, visual regression with Linux-only
  baselines, and a written flaky-test log with root causes ([`docs/flaky-tests.md`](docs/flaky-tests.md)).
- **Healer experiment:** 10 controlled app changes (locator changes vs real bugs), 3 runs each,
  classified from diffs — [`experiments/healer/`](experiments/healer/).
- **Every decision recorded** with alternatives and trade-offs in [`docs/adr/`](docs/adr/).

## Architecture

```mermaid
flowchart LR
  subgraph specs["tests/"]
    UI["login / cart / checkout"]
    A11y["a11y"]
    Net["network"]
    Vis["visual"]
    API["api/products"]
  end
  subgraph support["support code"]
    Fx["fixtures/test.ts<br/>page objects, axe, API client"]
    POM["pages/<br/>LoginPage, ProductsPage,<br/>CartPage, CheckoutPage"]
    Data["test-data/"]
    Client["api/ProductsApi.ts"]
  end
  Setup["auth.setup.ts<br/>(saved session)"]
  UI & A11y & Net & Vis --> Fx
  API --> Fx
  Fx --> POM
  Fx --> Client
  UI --> Data
  Setup -. storageState .-> UI
  POM --> SD[(saucedemo.com)]
  Client --> DJ[(dummyjson.com)]
```

| Project             | Runs                             | Browser         | Notes                             |
| ------------------- | -------------------------------- | --------------- | --------------------------------- |
| `setup`             | `auth.setup.ts`                  | Chromium        | Logs in once, saves the session   |
| `chromium`          | UI, accessibility, network specs | Chromium        | Depends on `setup`                |
| `firefox`, `webkit` | same as `chromium`               | Firefox, WebKit | Separate CI job                   |
| `visual`            | `visual.spec.ts`                 | Chromium        | Linux-only baselines (ADR-0004)   |
| `api`               | `tests/api/`                     | none            | One worker, in order (rate limit) |

## Getting started

```bash
npm ci
npx playwright install chromium
npm test
```

| Script                                 | Purpose                                     |
| -------------------------------------- | ------------------------------------------- |
| `npm test`                             | Chromium UI tests and API tests             |
| `npm run test:cross-browser`           | UI tests in Firefox and WebKit              |
| `npm run test:all`                     | All browsers and API (no visual tests)      |
| `npx playwright test --project=visual` | Screenshot tests (Linux only, see ADR-0004) |
| `npm run check`                        | Type check, lint and format check           |
| `npm run format`                       | Format all files with Prettier              |

A pre-commit hook (husky + lint-staged) runs ESLint, Prettier and `tsc` on every commit.

## What is covered

| Area          | Specs                                                  | Selenium counterpart                     |
| ------------- | ------------------------------------------------------ | ---------------------------------------- |
| UI            | `tests/login`, `cart`, `checkout` (8 scenarios)        | `ui-tests` (JUnit 5 + Selenium)          |
| Accessibility | `tests/a11y.spec.ts` (3 pages, WCAG 2.1 A/AA)          | `AccessibilityTests` (axe-core/selenium) |
| API           | `tests/api/products.spec.ts` (DummyJSON, 7 cases)      | `api-tests` (REST Assured)               |
| Network       | `tests/network.spec.ts` (images fail, scripts delayed) | —                                        |
| Visual        | `tests/visual.spec.ts` (`visual_user` vs baseline)     | —                                        |

## Documentation

| Document                                                             | Content                                          |
| -------------------------------------------------------------------- | ------------------------------------------------ |
| [ADR-0001](docs/adr/0001-tooling-baseline.md)                        | TypeScript, lint, format, hooks                  |
| [ADR-0002](docs/adr/0002-ui-parity-architecture.md)                  | Page objects, fixtures, locators, sessions       |
| [ADR-0003](docs/adr/0003-api-tests-and-ci.md)                        | API tests, CI pipeline                           |
| [ADR-0004](docs/adr/0004-mocking-visual-flaky.md)                    | Network mocking, visual regression, flaky policy |
| [ADR-0005](docs/adr/0005-healer-experiment.md)                       | Healer experiment design                         |
| [ADR-0006](docs/adr/0006-headless-healer-sessions.md)                | Headless healer sessions, fixed permissions      |
| [Selenium ↔ Playwright mapping](docs/selenium-playwright-mapping.md) | Every test and building block side by side       |
| [Selenium vs Playwright](docs/selenium-vs-playwright.md)             | Lines of code, setup, run time, failure rate     |
| [Flaky tests](docs/flaky-tests.md)                                   | Every flaky result, cause and fix                |
| [Healer experiment](experiments/healer/README.md)                    | Protocol, scenarios, results                     |

## Status

| Phase                           | State                                                                      |
| ------------------------------- | -------------------------------------------------------------------------- |
| 0 Tooling                       | Done                                                                       |
| 1 UI parity                     | Done                                                                       |
| 2 API + CI                      | Done                                                                       |
| 3 Mocking, visual, flaky policy | Done                                                                       |
| 4 Selenium comparison           | Done — 31 % less code, ≈ 2× faster in one paired session, 0 / 320 failures |
| 5 Healer experiment             | Harness and scenarios ready; runs pending                                  |

## License

MIT
