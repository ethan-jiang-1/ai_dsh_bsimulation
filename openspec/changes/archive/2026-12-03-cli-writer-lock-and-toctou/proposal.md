# Proposal: cli-writer-lock-and-toctou

## Why

Concurrent invocations of four CLI writer commands bypass `withLock(runDir)` during their read-check-write windows (`BUG-384`, `BUG-386`, `BUG-388`, `BUG-389`), breaking the single atomic writer contract in `run/protocol`:
- `bsim research plan|approve|record|accept` read/allocate IDs and update `research/plan.json`, `research/results.json`, `basis/sources.json`, and `basis/BASIS.md` outside `withLock`, producing duplicate `DEC`/`SRC` IDs and cross-file desync.
- `bsim advance` calls `writeCurrent(runDir, state)` outside `withLock` (and again in `catch`), overwriting `CURRENT.md` with a stale snapshot when another writer commits concurrently, failing `structure` gate.
- `bsim accept-pack` checks `compareAgentPack` outside `withLock`, letting concurrent runs commit multiple times and append duplicate check-log rows.
- `bsim block` checks terminal status (`closed`/`blocked`/`superseded`) outside `withLock`, appending a dangling `BLOCK REQUEST` after a concurrent `block_disposition block` commits.

## 可观察断言

- 入口: CLI commands `bsim research <plan|approve|record|accept>`, `bsim advance`, `bsim accept-pack`, `bsim block`
- 看到: Concurrent runs serialize cleanly under `withLock(runDir)` — no duplicate `DEC`/`SRC` IDs or `sources.json`/`BASIS.md` desync, no stale `CURRENT.md` overwrite during `advance`, single commit on concurrent `accept-pack`, and no dangling `BLOCK REQUEST` on a blocked run.
- 反例: Removing `withLock` in any of `research.mjs`, `lifecycle.mjs::advance`, `compat.mjs::acceptPack`, or `ledger.mjs::block` causes its dedicated concurrency regression in `tests/cli/concurrency.e2e.mjs` to go red.

## What Changes

- Serialize `research.mjs` write subcommands (`plan`, `approve`, `record`, `accept`) inside `withLock(runDir, ...)`.
- Serialize `lifecycle.mjs::advance`'s pre-gate `writeCurrent` inside `withLock(runDir, ...)` with a fresh-state revision check, and remove the unlocked `catch`-block `writeCurrent`.
- Serialize `compat.mjs::acceptPack` read/check/mutate/log inside `withLock(runDir, ...)`.
- Serialize `ledger.mjs::block` read/terminal-check/appendFeedback/appendJournal inside `withLock(runDir, ...)`.
- Add 4 concurrency regression tests in `tests/cli/concurrency.e2e.mjs` and refresh `checks/test/suite-census.json`.
- 明确不做：No changes to `withLock` primitive, `bsim check` locking (`2026-12-02-check-command-writes-check-log-without-lock`), or `adopt`/`export` (tracked in separate changes).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/research.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/scripts/bsim/commands/compat.mjs`, `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`
- Tests: `tests/cli/concurrency.e2e.mjs`, `checks/test/suite-census.json`
- Compatibility: Sequential CLI behavior and parked-advance stale-state refusal (`tests/lib/run/state.e2e.mjs`) remain unchanged.
- Acceptance: All 4 new concurrency regressions go RED before the fix and GREEN after; all 4 cards pass `pnpm backlog:prove-red`; `pnpm verify:fast` green; independent review PASS.

## Decomposition

- source_issue: `BUG-384-research-commands-bypass-writer-lock`
- change_count: 1
- this_change: none
- carried_issues: `BUG-386-advance-unlocked-writecurrent-corrupts-compass`, `BUG-388-accept-pack-concurrent-toctou-double-commit`, `BUG-389-block-command-toctou-appends-request-after-disposition`
- why_this_many: All 4 bugs are CLI read-check-write TOCTOU omissions of the same `withLock(runDir)` single-writer protocol contract (`run/protocol::state.json has one atomic writer with bounded lock wait`).
- not_split_because: One contract, one mechanism (`withLock(runDir)` around read-check-write), and one test lane (`tests/cli/concurrency.e2e.mjs`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/` (`research.mjs`, `lifecycle.mjs`, `compat.mjs`, `ledger.mjs`)
- seam: protocol
- bounded question: Ensure every CLI writer command performs its read-check-write critical section inside `withLock(runDir)` without leaving stale-snapshot overwrites or duplicate commits.
- adjacent contracts: `run/protocol::A block is a human-routed control state`, `run/lifecycle::A case records its agent pack and migrates or accepts compat explicitly`
- evidence seam: `tests/cli/concurrency.e2e.mjs`, `tests/lib/run/state.e2e.mjs`
- not in scope: `bsim check` check-log locking, `adopt`/`export` copy/target atomicity
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/`
- discovery entry: `bsim research`, `bsim advance`, `bsim accept-pack`, `bsim block`
- earliest capture layer: `tests/cli/concurrency.e2e.mjs`
