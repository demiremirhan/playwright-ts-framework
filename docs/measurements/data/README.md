# Measurement data

| Path                                                               | Content                                                               |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [`loc.json`](loc.json)                                             | Lines of code per file, both repositories (2026-12-14)                |
| [`session-a/report.md`](session-a/report.md)                       | Paired session used in the comparison: printed report, both tools     |
| [`session-a/selenium-runs.json`](session-a/selenium-runs.json)     | Session A, Selenium: 160 samples (8 scenarios × 20 Maven invocations) |
| [`session-b/playwright-runs.json`](session-b/playwright-runs.json) | Session B, Playwright only: 160 samples incl. `repeatUntil` retries   |

Session A's Playwright raw file was overwritten by session B before it was archived; its numbers
survive only in `session-a/report.md`. Running `node scripts/compare.mts …` writes new files into
this folder (`playwright-runs.json`, `selenium-runs.json`, `summary.json`).
