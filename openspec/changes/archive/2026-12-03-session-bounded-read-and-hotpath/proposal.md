# Proposal: session-bounded-read-and-hotpath

## Why

Four session-log performance, bounded-read, and fault-isolation defects (`BUG-346`, `BUG-347`, `BUG-394`, `BUG-395`, Family F3) share one structural root cause: callers performed redundant full zstd decompressions on unrelated or already-seen logs instead of filtering from bounded head metadata, caching per-run Lead evidence, and throttling hot-path event hooks:
- `BUG-346`: `trace.mjs::findWorkspaceSessions` (`bsim trace --orphans`) filters by `cwd` from the header, then unconditionally calls full `summarizeSessionLog(log)` on every same-workspace session before discarding sessions whose `workingDirectory` belongs to another run.
- `BUG-347`: `trajectory-diagnose.mjs::loadBucketTree` (`pnpm probe:trajectory`) decompresses every sibling in the Lead's workspace bucket via `readEvents(childLog)` before checking `parentSession` or `subagent/catalog`.
- `BUG-394`: `gates/pev.mjs::checkPev` repeats `childSessionsForRun` and full Lead `forEachSessionEvent` scans once per lane (up to 8 Lead decompressions on a 4-lane run), and lets an unreadable/corrupt Lead log crash `checkLeadValidateTampering`, hiding failing candidate lanes like `C1`.
- `BUG-395`: `host/session-link.mjs::installSessionLink` runs synchronous `attachSession` on every `session/event` (including bare-UUID subagents and high-frequency deltas) without deduplicating `warnPending` or stat-gating unchanged corrupt logs, while `trace.mjs::attachSession` calls full `summarizeSessionLog` solely to read `cwd` and `workingDirectory`.

## 可观察断言

- 入口: `findWorkspaceSessions` (`bsim trace --orphans`), `diagnoseRun` (`pnpm probe:trajectory`), `checkPev` (`bsim check --gate pev`), `installSessionLink` / `attachSession` (`bsim session`)
- 看到:
  - `findWorkspaceSessions` discards other-run workspace sessions from bounded head metadata (`working-directory/change`) without calling full `summarizeSessionLog` (`0` full reads on other-run zstd logs).
  - `diagnoseRun` resolves cataloged children directly when `subagent/catalog` is present, and head-filters (`readSessionHeader`) before `readEvents` on no-catalog buckets (`0` full reads on unrelated siblings).
  - `checkPev` isolates unreadable Lead logs into a single `lead session log unreadable` error while continuing to evaluate and report all failing lanes (`C1`), and caches child-session discovery + Lead tampering scans once per `checkPev` invocation while still detecting tampering on any lane.
  - `installSessionLink` ignores bare-UUID subagents (`0` warnings), filters to lifecycle trigger events, deduplicates `warnPending` and skips re-reading unchanged corrupt logs (recovering automatically when the log changes on disk), and `attachSession` validates from bounded head metadata first without full decompression.
- 反例: Reverting any of the 4 bounded-read / caching / throttling guards breaks its dedicated regression test in `tests/lib/evidence/session-log-cost.spec.mjs` or `tests/lib/host/host-session-link.spec.mjs`.

## What Changes

- Extend `packages/bizsim-pack/src/lib/session-log.mjs::readSessionHeader(logPath, { includeWorkingDirectory })` to return bounded `{ header, workingDirectory }` via `forEachSessionHeadEvent` without changing pinned exports.
- Use bounded head metadata in `packages/bizsim-pack/src/lib/trace.mjs::findWorkspaceSessions` (`BUG-346`) and `attachSession` (`BUG-395`, falling back to `summarizeSessionLog` only if `workingDirectory` is absent from the head).
- Use direct catalog lookup when present and `readSessionHeader` head-filtering otherwise in `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::loadBucketTree` (`BUG-347`).
- Memoize child discovery and Lead `VALIDATE.md` tampering scans once per `checkPev` call with `try/catch` fault isolation in `packages/bizsim-pack/src/lib/gates/pev.mjs` (`BUG-394`).
- Filter bare-UUID subagents and non-trigger events, stat-gate unchanged failed logs, and deduplicate `warnPending` in `packages/bizsim-pack/src/host/session-link.mjs::installSessionLink` (`BUG-395`).
- Add 4 dedicated regression tests across `tests/lib/evidence/session-log-cost.spec.mjs` and `tests/lib/host/host-session-link.spec.mjs`, and refresh `checks/test/suite-census.json`.
- 明确不做：No edits to `vendor/dsh`, no changes to pinned `session-log.mjs` exports, and no changes to the legacy no-catalog bucket discovery contract (`BUG-345`, held for user approval).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`
- Tests: `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/host/host-session-link.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Existing `readSessionHeader(logPath)` return value, pinned module export surfaces (`module-surface.spec.mjs`), and all trace/PEV/session-link/trajectory contracts remain intact.
- Acceptance: All 4 regressions RED before fix and GREEN after; all 4 cards pass `pnpm backlog:prove-red`; 93/93 tests GREEN; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-346-trace-orphans-decompresses-then-discards`
- change_count: 1
- this_change: none
- carried_issues: `BUG-347-trajectory-probe-unbounded-bucket-read`, `BUG-394-pev-gate-crashes-on-unreadable-lead-log-and-repeats-scans-per-lane`, `BUG-395-session-link-hot-path-full-decompress-and-subagent-flood`
- why_this_many: All 4 cards belong to Family F3 (bounded head reads, per-run scan memoization, and hot-path throttling over DSH session logs) sharing `readSessionHeader` and `trace.mjs`.
- not_split_because: Extending `readSessionHeader` once with bounded `workingDirectory` extraction serves both `findWorkspaceSessions` (`BUG-346`) and `attachSession` (`BUG-395`), while `loadBucketTree` (`BUG-347`) and `checkPev` (`BUG-394`) share the exact same F3 byte-count/scan-count oracle suite (`session-log-cost.spec.mjs`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`
- seam: protocol
- bounded question: Bound session-log reads to head metadata and per-run caches across orphan discovery, trajectory diagnosis, PEV gate checks, and live session linking without losing fault isolation or correctness.
- adjacent contracts: `run/evidence::Trajectory diagnosis analyzes a run's session tree read-only`, `run/evidence::PEV follows the active confirmed candidate set`
- evidence seam: `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/host/host-session-link.spec.mjs`
- not in scope: Legacy no-catalog bucket fallback (`BUG-345`, held for user approval), session-log lookup/parse resilience (closed in `2026-12-03-session-log-resilience-and-bsim-home`)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `bsim trace --orphans`, `pnpm probe:trajectory`, `bsim check --gate pev`, `bsim session` / `installSessionLink`
- earliest capture layer: `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/host/host-session-link.spec.mjs`
