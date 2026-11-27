# Design

## Context

`packages/bizsim-pack/src/lib/session-log.mjs` already scans DSH v3/v4 session logs and parses `parentSession`, `origin`, `agentPreset`, and `subagent/descriptor.label`. Extending it to capture `subagent/descriptor.mode` and list child subagents under a bounded cap lets `buildProcessDetail` emit a real `subagents` field consumed directly by `processDocument`.

## Goals / Non-Goals

- Goals:
  - Derive real `subagents: [{ sessionId, mode, role }]` from child subagent logs under `$BSIM_HOME`/`$DSH_HOME/sessions` (or injectable `{ sessionsDir }`) plus optional explicit `state.subagents`.
  - Keep scanning fail-closed, symlink-safe, and bounded (header/descriptor scan capped per file and max 32 subagents).
  - Remove dead `d.steps` lookup from `collectSubagents(d)` in `surfaces/process.mjs`.
- Non-Goals:
  - Scan global `~/.dsh` when neither `DSH_HOME`/`BSIM_HOME` nor explicit `sessionsDir` is provided.

## Decisions

1. Resolve default sessions root strictly from configured `BSIM_HOME`/`DSH_HOME` env vars (`configuredSessionsRoot()`) so tests and isolated runs never read `~/.dsh`.
2. Scan standard two-level DSH session layout `<sessionsRoot>/<group>/<sessionId>/session.{v4,v3}.jsonl[.zstd]` (and direct `<sessionsRoot>/<sessionId>`), rejecting symlinks via `lstatSync` + `insidePath`.
3. Stop `forEachSessionEvent` early once `<= 32` events are inspected or metadata (`origin`, `parentSession`, `mode`, `label`) is collected.

## Alternatives

- Remove the subagent UI from `ProcessTab`: rejected because `subagent/descriptor` + `parentSession` are real DSH persistence facts and cockpit spec requires optional `dsh-resource://subagentchat/session/...` links when subagent metadata exists.

## Risks / Trade-offs

- If many sessions accumulate in an isolated home, bounding read to the first 32 events of each session log keeps latency small while capturing header + `subagent/descriptor`.
