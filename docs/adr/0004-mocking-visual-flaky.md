# ADR-0004: Network mocking, visual regression and flaky-test policy

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Phase 3 adds capabilities the Selenium suite does not have. Each needs at least one meaningful
test and a recorded decision. Accessibility checks (also listed for this phase) were already
ported in phase 1 (ADR-0002, decision 8).

saucedemo.com is a client-side app without a backend API: after the page loads, every action
runs in the browser. Network mocking therefore cannot replace API responses here; it can only
change how the static assets (scripts, images) arrive.

## Decisions

### 1. Network mocking: failure and delay of static assets

- `tests/network.spec.ts`:
  - **Failure:** every image request is aborted; the products page must still list 6 items and
    adding to the cart must work.
  - **Delay:** every script arrives 2 s late; login must still work with no explicit wait,
    because locators wait until the app has rendered the form.
- Both tests count the intercepted requests and assert the count is above zero, so a route that
  silently matches nothing cannot produce a green test.
- `page.route()` disables the HTTP cache for the page, so routed requests really hit the handler.
- **Selenium equivalent:** none in the suite. Selenium 4 can intercept requests through the
  Chrome DevTools Protocol (Chromium only) or WebDriver BiDi; Playwright's `route()` works the
  same way in all three browser engines.
- **Not done:** mocking a JSON API in the UI (no such calls on saucedemo); HAR replay.
- **Revisit when:** the system under test has a backend API — then fulfil responses with
  `route.fulfill()` to test error states (500, empty list, slow API) that are hard to produce
  for real.

### 2. Visual regression with `toHaveScreenshot()`

- One baseline, `inventory-list.png`, taken from `standard_user`. A second test logs in as
  `visual_user` (saucedemo's user with deliberate UI bugs) and compares against the **same**
  baseline; it is marked `test.fail()`. It proves the check detects real visual bugs and turns
  red if the check ever stops seeing them.
- The screenshot covers the inventory list only, not the full page: the footer contains the
  current year and would break the baseline every January.
- **Baselines are Linux-only.** Font rendering differs between Windows and Linux, so a baseline
  from a Windows laptop fails on CI. Visual specs run in their own `visual` project, which
  `npm test` does not include; CI runs it on `ubuntu-latest`.
- Baselines are created and updated only by the manual workflow
  `.github/workflows/update-visual-baselines.yml`, which runs the `@baseline` test with
  `--update-snapshots=all` and commits the result. The `visual_user` test is excluded, so it
  can never overwrite the baseline.
- **Alternatives:** a hosted service (Percy, Chromatic, Applitools: cross-platform rendering and
  review UI, but paid and an external dependency); a Docker image locally (exact, but needs
  Docker on every machine); baselines per OS (doubles the files to review).
- Default tolerance (no `maxDiffPixels`): the baseline is compared on the same OS and browser
  build, so differences should be zero.

### 3. Flaky-test policy

- **Retries:** 2 on CI, 0 locally. Locally a failure should be seen, not retried away.
- **Trace:** `on-first-retry` — every retried test on CI has a trace in the published report.
- **Flaky tests do not fail the build** (`failOnFlakyTests` stays off): the suite depends on two
  public sites, and a red build for a network hiccup would train people to ignore red builds.
  Instead, every flaky result is **logged** in [`docs/flaky-tests.md`](../flaky-tests.md) with
  cause, fix and verification command, and fixed at the cause.
- **Fixes wait for a condition, never for time.** `waitForTimeout()` is not used. If an action
  needs a precondition the app does not expose, the action is repeated until its effect is
  visible (`pages/actions.ts` → `repeatUntil`, F-001 and F-002). Every repeat is recorded as an
  `action-retried` annotation in the report, so the workaround cannot hide a real
  "works only on the second try" bug.
- **Detection:** before a phase is closed, the suite runs locally with `--repeat-each=5` in all
  browsers. This found F-001 (WebKit), which a single run would not have shown.
- **Revisit when:** the suite runs against a controlled environment — then turn on
  `failOnFlakyTests` on CI.

## Consequences

- CI is red until the first baseline exists: after the first push, run "Update visual
  baselines" once (Actions tab → Run workflow). Commits made by that workflow do not trigger CI
  themselves (GitHub prevents loops with `GITHUB_TOKEN`), so re-run CI afterwards.
- Visual tests can be run on Windows only through Docker or CI.
- `docs/flaky-tests.md` is a living document; an empty log is not proof of a stable suite.
