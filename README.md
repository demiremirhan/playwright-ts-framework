# playwright-ts-framework

Playwright + TypeScript port of a Selenium + Java test suite for saucedemo.com, with a measured
comparison of both approaches and an experiment with Playwright Test Agents.

> **Status:** work in progress — phase 1 (UI parity: 8 scenarios + 3 accessibility checks) complete.
> Mapping to the Selenium suite: [`docs/selenium-playwright-mapping.md`](docs/selenium-playwright-mapping.md).

## Getting started

```bash
npm ci
npx playwright install chromium
npm test
```

## Scripts

| Script           | Purpose                           |
| ---------------- | --------------------------------- |
| `npm test`       | Run the Playwright tests          |
| `npm run check`  | Type check, lint and format check |
| `npm run format` | Format all files with Prettier    |

## Decisions

Architecture decisions are recorded in [`docs/adr`](docs/adr).
