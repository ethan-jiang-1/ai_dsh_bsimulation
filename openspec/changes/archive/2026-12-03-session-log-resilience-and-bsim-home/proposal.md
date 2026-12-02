# Proposal: session-log-resilience-and-bsim-home

## Why

Four session-store and log-adapter defects (`BUG-392`, `BUG-393`, `BUG-396`, `BUG-356`, Family F3) share one structural root cause in `packages/bizsim-pack/src/lib/session-log.mjs` and its `findWorkspaceSessions` / `checkPev` consumers:
- `BUG-392`: `findSessionDir`, `unsupportedIn`, `realChildDirs`, and `describeSessionLookup` throw uncaught `EACCES`/`ENOTDIR` on unreadable or non-directory `$DSH_HOME/sessions`, crashing `detail=process` (HTTP 400), `bsim trace` (preventing fallback to frozen `logs/session-summary.json`), `bsim publish` (skipping `publish | FAIL` audit logging), and `bsim check --gate trace`, and allowing a regular file in an earlier group to shadow a real session directory.
- `BUG-393`: `sessionsRoot`, `describeSessionLookup`, and `gates/pev.mjs::checkValidatorEvidence` read only `DSH_HOME` while `configuredSessionsRoot` reads `BSIM_HOME || DSH_HOME`, causing single-command split-brain (`lookup.home: null` alongside discovered `childSessions`), failing `trace --orphans`, and letting `attachSession` bypass log verification and write nonexistent session IDs into `state.json`.
- `BUG-396`: `forEachSessionHeadEvent` drops trailing-newline-free events; `forEachSessionEvent` (zstd) and `readSessionHeader` lack `StringDecoder('utf8')` and cross-frame line carry (corrupting split CJK UTF-8 and returning `null` on split headers); `resolveSessionLog` lets a directory `session.v4.jsonl.zstd` shadow a regular `session.v4.jsonl`; and `findSessionDir` lets an earlier empty group directory shadow a later real log.
- `BUG-356`: `trace.mjs::findWorkspaceSessions` catches errors per session but not per group, so a single looping symlink (`G18`) or `chmod 000` (`EACCES`) group aborts the entire `trace --orphans` scan with exit 2 and empty stdout.

## 可观察断言

- 入口: `describeSessionLookup`, `findSessionDir`, `resolveSessionLog`, `listChildSubagents`, `readSessionHeader`, `summarizeSessionLog`, `findWorkspaceSessions`, `attachSession`, `traceRun`, `publishRun`, `checkTrace`, `checkPev`, `buildProcessDetail`
- 看到:
  - Unreadable (`chmod 000`) or non-directory (`ENOTDIR`) `$DSH_HOME/sessions` degrades cleanly across `buildProcessDetail`, `traceRun` (frozen fallback), `publishRun` (`publish | FAIL` audit row), and `checkTrace`; a regular file in an earlier group never shadows a real session directory.
  - `BSIM_HOME` without `DSH_HOME` is honored consistently across `sessionsRoot`, `describeSessionLookup`, `attachSession` (refusing nonexistent IDs), `traceFacts`, `findWorkspaceSessions`, and `checkPev` (and whitespace `DSH_HOME` is treated as unset).
  - Trailing-newline-free 1-line and 2-line subagent logs, zstd cross-frame headers and split multi-byte UTF-8 CJK strings, `session.v4.jsonl.zstd` directory shadows, and earlier empty-group shadows all parse and resolve accurately.
  - `findWorkspaceSessions` skips looping symlink (`G18`) and `chmod 000` (`EACCES`) groups while returning all healthy workspace sessions.
- 反例: Reverting any of the 4 guards breaks its dedicated regression test in `tests/lib/evidence/session-log.spec.mjs`.

## What Changes

- Unify home resolution (`configuredHome()` -> `BSIM_HOME || DSH_HOME`, trimmed) across `sessionsRoot`, `describeSessionLookup`, `configuredSessionsRoot` in `packages/bizsim-pack/src/lib/session-log.mjs` and `checkValidatorEvidence` in `packages/bizsim-pack/src/lib/gates/pev.mjs` (`BUG-393`).
- Guard `findSessionDir`, `resolveSessionLog`, `unsupportedIn`, and `realChildDirs` in `packages/bizsim-pack/src/lib/session-log.mjs` against `isProbeFsError` (`GrammarError`, `ENOENT`, `ENOTDIR`, `EACCES`, `EPERM`, `ELOOP`, `ENAMETOOLONG`), enforce `isDirectory()`/`isFile()`, and prefer a group directory containing a log over an earlier empty directory (`BUG-392`, `BUG-396`).
- Add `StringDecoder('utf8')`, cross-frame line carry, and final EOF carry flush to `forEachSessionEvent` (zstd), `forEachSessionHeadEvent`, and `readSessionHeader` in `packages/bizsim-pack/src/lib/session-log.mjs` (`BUG-396`).
- Guard the per-group probe (`insidePath`, `statSync`, `readdirSync`) in `packages/bizsim-pack/src/lib/trace.mjs::findWorkspaceSessions` (`BUG-356`).
- Add 4 dedicated regressions in `tests/lib/evidence/session-log.spec.mjs` and refresh `checks/test/suite-census.json`.
- 明确不做：No edits to `vendor/dsh`, no changes to legacy no-catalog bucket discovery (`BUG-345`, held for user approval), and no bounded-head / hot-path throttling changes (`BUG-346`, `BUG-347`, `BUG-394`, `BUG-395`, handled in C4b).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`
- Tests: `tests/lib/evidence/session-log.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Existing pinned exports of `session-log.mjs` and error message strings (`DSH_HOME is required to read DSH session logs`) are preserved verbatim.
- Acceptance: All 4 regressions RED before fix and GREEN after; all 4 cards pass `pnpm backlog:prove-red`; 98/98 evidence/publish/PEV tests GREEN; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-392-session-lookup-crashes-on-unreadable-sessions-dir`
- change_count: 1
- this_change: none
- carried_issues: `BUG-393-bsim-home-ignored-by-session-lookup-and-attach`, `BUG-396-session-log-head-drop-zstd-split-and-dir-shadow`, `BUG-356-trace-orphans-fails-on-one-bad-session-group`
- why_this_many: All 4 cards belong to Family F3 (session-store lookup, streaming parse integrity, `BSIM_HOME` single-owner resolution, and fault isolation) centered on `session-log.mjs` and `trace.mjs`.
- not_split_because: Fixing `findSessionDir`, `resolveSessionLog`, `configuredHome`, and group-level fault isolation together prevents re-introducing lookup/shadow drift across callers.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`
- seam: protocol
- bounded question: Make session-store lookup and streaming log parsing resilient to unreadable/shadowing filesystem entries, cross-frame zstd/UTF-8 boundaries, and `BSIM_HOME`-only environments without crashing healthy runs.
- adjacent contracts: `platform/deployment::The CLI reads and writes isolated home and profile state`, `cockpit/projection::Process projection narrates phases, gate state, and child subagents read-only`
- evidence seam: `tests/lib/evidence/session-log.spec.mjs`
- not in scope: Legacy bucket-scan contract (`BUG-345`), bounded head filtering & hot-path throttling (`BUG-346`, `BUG-347`, `BUG-394`, `BUG-395`)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `bsim trace`, `bsim session`, `bsim publish`, `bsim check --gate trace|pev`, `/bizsim/projection?detail=process`
- earliest capture layer: `tests/lib/evidence/session-log.spec.mjs`
