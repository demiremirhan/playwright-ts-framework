# ADR-0001: Tooling baseline and quality gates

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

This repository ports an existing Selenium + Java test suite (saucedemo.com, 8 scenarios)
to Playwright + TypeScript, measures the two approaches against each other, and later runs
an experiment with Playwright Test Agents (healer). Before writing tests, the project needs
a baseline that keeps code quality enforceable by tools rather than by discipline.

## Decisions

### 1. System under test

The main suite runs against the public saucedemo.com. The AI experiment uses
`saucelabs/sample-app-web` (MIT) running locally, so the UI can be broken on purpose
without depending on a third party.

### 2. Reporting: Playwright HTML reporter + Trace Viewer

- **Alternatives:** Allure (history and trends); both reporters together.
- **Why:** built in, no extra dependencies, and the trace (DOM snapshots, network, console
  per step) is Playwright's main debugging advantage. Measurements for the Selenium
  comparison are taken from the JSON reporter instead of Allure trend charts.
- **Revisit when:** a team needs historical trends or Allure TestOps integration.

### 3. Strict TypeScript with a separate type-check gate

- Playwright strips types at runtime and does **not** type-check; a test with a type error
  can pass. `tsc` runs as a separate gate (`npm run typecheck`).
- `strict` plus `noUncheckedIndexedAccess`, because indexing into lists of elements is common
  in test code and an empty list should fail at compile time, not at runtime.

### 4. TypeScript pinned to 6.0.x

- TypeScript 7 is available, but typescript-eslint (8.x) supports only `<6.1.0`.
- **Alternatives:** stay on 7 and drop typed linting; force-install with
  `--legacy-peer-deps` (ESLint crashes at runtime); run both versions side by side.
- **Why:** type-aware linting (decision 5) is worth more than the compiler speed-up at this
  project size. Pinned with `~6.0.0`.
- **Revisit when:** typescript-eslint supports TypeScript 7.

### 5. ESLint with type-aware rules and the Playwright plugin

- `typescript-eslint` `recommendedTypeChecked` instead of `recommended`.
- **Why:** `@typescript-eslint/no-floating-promises` catches every missing `await`,
  including on Playwright actions such as `click()`. A missing `await` is valid TypeScript
  and often lets the test pass by chance — a typical source of flaky tests.
- `eslint-plugin-playwright` is applied to `tests/**` only.

### 6. Prettier with minimal configuration

- Only `singleQuote` and `printWidth: 100`; everything else stays default.
- `eslint-config-prettier` is not needed: the ESLint and typescript-eslint presets in use no
  longer contain formatting rules.
- Exact version pinned, because formatting output can change between minor versions.

### 7. LF line endings enforced in the repository

`.gitattributes` with `* text=auto eol=lf`. Without it, Git on Windows checks files out with
CRLF and `prettier --check` fails locally while passing on Linux CI.

### 8. Pre-commit hook (husky + lint-staged), CI as the enforced gate

- ESLint (no auto-fix, zero warnings) and Prettier (auto-fix) on staged files; `tsc` on the
  whole project, because type errors can surface in files that were not changed.
- **Why both hook and CI:** the hook gives fast local feedback but can be bypassed
  (`--no-verify`); CI (phase 2) runs `npm run check` and cannot be bypassed.

### 9. Chromium only by default

- Keeps local runs and debugging fast and keeps the Selenium comparison fair.
- Firefox and WebKit will be added as a separate CI job in phase 2.

## Consequences

- `npm run check` runs all static gates (type check, lint, format) with one command.
- TypeScript must be upgraded manually once typescript-eslint supports version 7.
- Cross-browser coverage is deferred to phase 2.
