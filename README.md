# playwright-ts-framework

[![CI](https://github.com/demiremirhan/playwright-ts-framework/actions/workflows/ci.yml/badge.svg)](https://github.com/demiremirhan/playwright-ts-framework/actions/workflows/ci.yml)

Playwright + TypeScript port of a Selenium + Java test suite for saucedemo.com, with a measured
comparison of both approaches and an experiment with Playwright Test Agents.

> **Status:** work in progress — phases 0–2 complete (UI parity, API tests, CI).
> Latest test report: <https://demiremirhan.github.io/playwright-ts-framework/>

## Getting started

```bash
npm ci
npx playwright install chromium
npm test
```

## Scripts

| Script                       | Purpose                           |
| ---------------------------- | --------------------------------- |
| `npm test`                   | Chromium UI tests and API tests   |
| `npm run test:cross-browser` | UI tests in Firefox and WebKit    |
| `npm run test:all`           | All projects                      |
| `npm run check`              | Type check, lint and format check |
| `npm run format`             | Format all files with Prettier    |

## What is covered

| Area          | Specs                                             | Selenium counterpart                     |
| ------------- | ------------------------------------------------- | ---------------------------------------- |
| UI            | `tests/login`, `cart`, `checkout` (8 scenarios)   | `ui-tests` (JUnit 5 + Selenium)          |
| Accessibility | `tests/a11y.spec.ts` (3 pages, WCAG 2.1 A/AA)     | `AccessibilityTests` (axe-core/selenium) |
| API           | `tests/api/products.spec.ts` (DummyJSON, 7 cases) | `api-tests` (REST Assured)               |

Mapping test by test: [`docs/selenium-playwright-mapping.md`](docs/selenium-playwright-mapping.md).

## Decisions

Architecture decisions are recorded in [`docs/adr`](docs/adr).
