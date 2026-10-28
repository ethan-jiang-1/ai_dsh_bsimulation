# Proposal: streaming-session-log

## Why

A 42 MB synthetic session log (40 × 1 MB tool results) peaks at ~336 MB RSS
because the adapter materializes the whole text and every event. A larger real
log would OOM `bsim publish`/`trace` instead of failing with a usable message.
The data is append-only and only summary facts are needed, so holding all of it
is unnecessary.

## What Changes

- `forEachSessionEvent` streams a log: 1 MiB chunks with a `StringDecoder` for
  UTF-8 boundaries, zstd frames fed one at a time, and a carry for lines that
  span chunks/frames. A visitor can stop the scan.
- `findSessionEvent` returns the first match and stops.
- The summary, timeline, and publish scans use the streaming reader; the
  summary's free-text fields are capped at 1 MiB.
- `readSessionText`/`readEvents` remain for fixtures and are documented as
  materializing.
- 明确不做：no worker/child process, no change to the log format or supported
  generations, and no new event type.

## Capabilities

### New Capabilities

- none: `run-protocol` owns session-log access.

### Modified Capabilities

- `run-protocol`: the adapter processes events incrementally.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `src/lib/publish.mjs`, `tests/lib/evidence/session-log.test.mjs`,
  `docs/design/80-case-data.md`.
- Compatibility: same parsed events and summary fields for existing logs; a
  line spanning frames now parses instead of being split into two skipped lines.
- Acceptance: the 42 MB probe completes with lower peak memory; a 1.5 MB line
  and a frame-split line parse once; scans stop early.

## Decomposition

- source_issue: `2026-10-28-streaming-session-log`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one reader contract shared by summary, timeline, and publish.
- not_split_because: fixing only one consumer leaves the others materializing.
- landing_order: requirement -> tests -> adapter -> publish -> docs -> close.

## Change Focus

- primary owner: `run-protocol` session adapter
- seam: protocol
- bounded question: how much of a session log must be in memory to answer the
  summary, timeline, and present questions?
- adjacent contracts: `run-gates` (publish evidence), `distribution` (export)
- evidence seam: a multi-megabyte log, a long line, and a frame-split line
- not in scope: streaming the compressed buffer itself
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `bsim publish`, `bsim trace`, `bsim check --gate trace`
- earliest capture layer: the session log reader
