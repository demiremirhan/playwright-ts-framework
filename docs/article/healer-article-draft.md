# Does Playwright's healer fix your tests — or hide your bugs?

_Draft. Numbers marked `[…]` come from `experiments/healer/results/` once the runs are done._

## TL;DR

- 10 controlled failures (4 locator changes, 6 real bugs), 3 runs each, Playwright 1.66.0,
  Claude Code `[version]`, model `[model]`.
- Locator changes: `[x]/12` repaired correctly.
- Real bugs: `[y]/18` flagged, `[z]/18` masked — the test went green while the bug was still there.
- One-line takeaway: `[…]`

## Why this question

- AI-generated and AI-repaired test code is now part of QA job descriptions; reviewing it is the
  new skill.
- The healer's own instructions: fix "assertions and expected values", keep going until the test
  passes. A test that passes is not the same as a test that is right.

## Setup

- App: saucedemo's open-source code, pinned, run locally; suite: this repository (Playwright +
  TypeScript port of a Selenium suite).
- Scenarios table (short version of `scenarios.md`).
- Protocol: fresh session, fixed prompt, no hints; classification from diff + independent re-run.

## Results

- Table: scenario × run → class.
- Locator changes: what good repairs looked like (one diff).
- Bugs: the masking patterns that actually occurred (one diff per pattern, e.g. changed
  expected value, `force: true`, `goto` shortcut).
- Consistency across runs: did the same scenario get different treatment?

## What this means for a team using the healer

- Treat healer output like a pull request from a new colleague: review every changed `expect`.
- Guardrails that would have caught the masked cases: `[e.g. CI rule that flags changed
expected values; healer only allowed to edit page objects, not specs]`.
- Where the healer is genuinely useful: `[…]`.

## Limits

- One app, one model, 30 runs; no claim beyond that.
- Scenarios were designed to have one correct answer; real failures are messier.

## Reproduce it

- Repository link, `experiments/healer/README.md`, exact versions.
