# ADR-0003: API tests and CI pipeline

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Phase 2 adds the API layer of the Selenium suite (module `api-tests`, REST Assured against
DummyJSON) and a CI pipeline. After this phase the repository should be usable as a portfolio
project on its own (milestone M1): every push runs the quality gates and the tests, and the
latest report is published.

## Decisions

### 1. API tests with Playwright's `request` fixture

- The 5 REST Assured tests (7 cases, one parameterised) are ported to `tests/api/products.spec.ts`
  and run in their own `api` project, which starts no browser.
- **Alternatives:** a separate HTTP client (axios, supertest) or a second test runner.
- **Why:** one runner, one report and one CI job for UI and API; the `request` context shares
  configuration (base URL, headers, tracing) with the rest of the suite and can later share
  cookies with a browser context.
- **Selenium equivalent:** `ProductClient` + `SpecFactory`. The client is kept (`api/ProductsApi.ts`)
  but returns raw responses; there is no response-spec builder, because the shared contract
  (status 200, JSON content type) is a three-line helper in the spec.
- Playwright does not throw on 4xx/5xx, so the 404 test reads `response.status()` directly; the
  Selenium client needed a `try/catch` around `HttpResponseException` for the same check.
- The response-time limit (`api.timeout.ms=10000`) is kept as a per-request `timeout`.
- `Thread.sleep(500)` before each test (rate limit) is replaced by running the API project with
  `fullyParallel: false`: one file, one worker, requests in order.

### 2. Response types are compile-time only

- `api/types.ts` describes the fields the tests read. `response.json()` returns `any`; the cast to
  `Product` gives autocompletion and type checking in the test, but does **not** validate the
  payload — unlike Jackson, which fails on a type mismatch.
- **Alternative:** runtime schema validation with zod or JSON Schema (ajv).
- **Revisit when:** contract checks become a goal of the suite (then validate the schema once
  per endpoint instead of asserting single fields).

### 3. GitHub Actions on GitHub-hosted runners (K4)

- **Alternatives:** add a manually triggered job on the self-hosted home server.
- **Why:** free for public repositories, reproducible by anyone, no maintenance; a self-hosted
  runner on a public repository would also let workflows from forks run on a private machine.
  The self-hosted variant is already shown in the earlier showcase project.

### 4. Pipeline shape

| Job             | Runs                                                     | Purpose                                 |
| --------------- | -------------------------------------------------------- | --------------------------------------- |
| `checks`        | `npm run check` (tsc, ESLint, Prettier)                  | Cheap gate; test jobs wait for it       |
| `test` (×2)     | Chromium + API, `--shard=1/2` and `--shard=2/2`          | Main suite, split across two machines   |
| `cross-browser` | Firefox + WebKit                                         | Separate job, does not block the report |
| `report`        | `merge-reports` of the blob reports into one HTML report | One report for all shards               |
| `pages`         | Deploys the merged report to GitHub Pages (`main` only)  | Public link in the README               |

- **Sharding** is shown deliberately: with ~20 tests it saves little time, but it is the
  pattern that scales, and it requires the blob reporter and a merge step.
- **Failing tests fail the build.** The Selenium pipeline uses `continue-on-error: true` on the
  test steps, so it stays green when tests fail; this pipeline does not.
- **Retries:** 2 on CI, 0 locally; `trace: 'on-first-retry'` records a trace exactly when a test
  failed once. The flaky-test policy itself is phase 3.
- **Browsers are not cached:** Playwright recommends `playwright install --with-deps` on every
  run, because restoring the cache takes about as long as the download and system dependencies
  cannot be cached anyway.
- Node version comes from `.nvmrc` (24), the same file local tools read.
- Permissions are `contents: read` by default; only the `pages` job gets `pages: write` and
  `id-token: write`.

## Consequences

- `npm test` runs Chromium + API locally; `npm run test:cross-browser` runs Firefox and WebKit
  (needs `npx playwright install firefox webkit` once).
- GitHub Pages must be enabled once in the repository settings (Source: GitHub Actions).
- The suite depends on two public services (saucedemo.com, dummyjson.com). CI runs on push and
  pull request only, not on a schedule, so an outage of either service shows up as a red build
  on the next push.
