# ADR-0006: Headless healer sessions

- **Status:** Accepted
- **Date:** 2026-12-15
- **Amends:** [ADR-0005](0005-healer-experiment.md), decision 3

## Context

ADR-0005 planned 30 interactive Claude Code sessions: an operator opens `claude`, pastes the
fixed prompt, waits without answering and runs `lab.mts record`. In practice an interactive
session asks for permission before edits and MCP tool calls. Every answer to such a prompt is an
operator decision that can differ between runs, and 30 attended sessions take several hours.

## Decision

Each run is a headless session, started by `node experiments/healer/lab.mts batch`:

- `claude -p` with the fixed prompt on stdin (same words as before, on one line).
- **Fixed permission policy in code** (`CLAUDE_ARGS` in `lab.mts`): `acceptEdits`, the
  `playwright-test` MCP server allowed, `Bash` disallowed. The healer agent's own tool list
  contains no shell, so this only stops the calling session from working around the agent.
  Nothing is asked during a run.
- Only the MCP server from the experiment's config is loaded (`--strict-mcp-config`). On Windows
  it is started through `cmd /c npx`; the config is written to `experiments/healer/.local/`.
- A run is stopped after 20 minutes and recorded with `timedOut: true`.
- The session's stream-json transcript is saved next to the results; facts from it (Claude Code
  version, models, tool calls, whether the healer agent was used, the final answer) go into
  `run-N.json` under `session`. Transcripts are gitignored because of their size; the final
  answer, which the classification needs, is committed.
- A session that cannot say anything about the healer — MCP server not connected, no result,
  or an error before the first tool call (for example a usage limit) — is not recorded: the test
  code is restored and the batch stops. Starting the batch again continues with the first
  scenario/run that has no result.

- **Added 2026-12-16:** the session may not read `experiments/` (`Read(./experiments/**)` denied
  via `--settings`). In run B4 #1 a Grep hit showed the scenario patch's file name, which
  describes the injected bug; the agent reported this itself. That run is kept and marked
  contaminated; B4 is repeated as run 2.

## Alternatives

- **Interactive sessions (ADR-0005 as written).** Closer to everyday use, but operator answers
  become a variable, and they need a person at the machine for every run.
- **`--dangerously-skip-permissions`.** No prompts either, but also allows the shell; a run
  could then pass by changing files outside the test code or the app itself.

## Consequences

- One command runs the whole experiment; a usage limit only pauses it.
- Results describe the healer under this permission policy. The article states it.
- `record` keeps working for a manual interactive run, so a single run can still be inspected by
  hand.
