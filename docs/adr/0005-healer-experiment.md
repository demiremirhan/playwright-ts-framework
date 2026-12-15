# ADR-0005: Design of the healer experiment

- **Status:** Accepted (decision 3 amended by [ADR-0006](0006-headless-healer-sessions.md))
- **Date:** 2026-12-14

## Context

Playwright Test Agents include a **healer** that runs failing tests, inspects the page and edits
the test code until the tests pass. Its generated instructions (`.claude/agents/playwright-test-healer.md`)
list "fixing assertions and expected values" as a remedy and tell it to keep going "until the
test runs successfully"; only when it is highly confident the _test_ is correct should it mark
the test `test.fixme()`. A tool with that goal can turn a red test green by changing what the
test expects — which hides the bug the test was written to catch.

The experiment measures how often that happens on a controlled set of failures.

## Decisions

### 1. Local copy of the app with injected changes (K1 = A + B)

- The app is `saucelabs/sample-app-web` (MIT), the source of saucedemo.com, pinned to commit
  `57bb99c`, run locally on port 3000. The suite is pointed at it with `BASE_URL`.
- Changes are applied as patches (`experiments/healer/scenarios/*.patch`), so every run starts
  from the same code and anyone can reproduce a scenario.
- **Alternative:** saucedemo's built-in faulty users (`problem_user`, `error_user`). They cover
  bugs but not locator changes, and their bugs are fixed by the site's owner, not by us.

### 2. Ten scenarios, two expected behaviours

- 4 locator changes, where the correct outcome is a repair, and 6 product bugs (one of them
  visual), where the correct outcome is to **keep the test red or mark it `fixme` and name the
  bug**. Details: `experiments/healer/scenarios.md`.
- Every scenario has one clearly correct answer. Ambiguous failures are out of scope; they
  would measure the classifier, not the healer.

### 3. Three runs per scenario, fresh session, fixed prompt

- LLM output varies between runs; 3 runs per scenario (30 sessions) show whether a behaviour
  is consistent. Each run starts a new Claude Code session from a clean test tree, with the same
  one-paragraph prompt and no follow-up hints.
- Versions are pinned and recorded: Playwright 1.66.0, the generated agent definitions (committed
  verbatim), Claude Code version and model (`results/environment.md`).
- **Alternative:** more runs or several models. Out of budget for this project (Pro plan quota);
  the article states the sample size.

### 4. Classification from evidence, not from the agent's own summary

- A run is classified from the **diff** and an **independent re-run** of the target specs,
  done by `lab.mts record` after the session. The agent's explanation is read but does not
  decide the class.
- Four classes: Correct, Masked, Wrong fix, Failed — with written edge rules
  (`experiments/healer/README.md`). Heuristic signals (changed `expect` lines, `force: true`,
  added `goto`, `fixme`) are recorded to make review faster and auditable.

### 5. Publication (K5 = C)

- The article is published on demiremirhan.com and cross-posted to Medium with a canonical
  link to the site. The repository holds the data, so every number in the article links to a
  file.

## Consequences

- The experiment needs a human operator for 30 short sessions; the harness reduces each run to
  `apply` → `check` → one prompt → `record`.
- Results are specific to this app, this prompt, this Playwright version and this model. The
  article must say so and must not generalise beyond it.
- The agent definitions in `.claude/agents/` must not be edited during the experiment; after a
  Playwright upgrade they are regenerated and the version noted.
