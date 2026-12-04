# Proposal: fix-state-lock-canonical-reentry

<!-- If this change records a durable decision, add one row to docs/reference/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

## Why

`withLock` (`packages/bizsim-pack/src/lib/state.mjs`) used `path.resolve(runDir)` rather than `canonicalPath(runDir)` as the `heldLocks` re-entry key. Re-entering the same physical case directory via a symlink alias (or macOS `/tmp` -> `/private/tmp`) missed `heldLocks` and deadlocked against `.bsim.lock` (`BUG-511`).

## 可观察断言

- 入口: `withLock(runDir, fn)` / nested `mutateState` inside lock-holding commands
- 看到: Nested `withLock` calls targeting `realDir` and `linkDir` (symlink to `realDir`) in the same process succeed without self-deadlock.
- 反例: Reverting `canonicalPath(runDir)` back to `path.resolve(runDir)` breaks `tests/lib/run/lock-internals.spec.mjs :: withLock re-enters through a symlink alias without self-deadlock`.

## What Changes

- Reuse `canonicalPath(runDir)` from `lib/paths.mjs` inside `withLock` so `heldLocks` tracks physical directory identity across symlink aliases.
- 明确不做：不改变跨进程 `.bsim.lock` 互斥等待与死锁回收语义，也不允许符号链接越界替代 `caseFiles` 读写防护。

## Capabilities

### New Capabilities

- none: existing `run/lifecycle` / `run/protocol` lock contract already governs re-entrant single-process serialization.

### Modified Capabilities

- none: skip-specs bug-fix hardening `withLock` path canonicalization (`x-conforms-to: run/lifecycle::Case operations use contained I/O channels and reject invalid paths`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.mjs`
- Compatibility: backward-compatible across POSIX symlinks, non-existent leaves, and cross-process `.bsim.lock` contention.
- Acceptance: `tests/lib/run/lock-internals.spec.mjs`, `state.e2e.mjs`, `defensive-coverage.spec.mjs`, `pnpm typecheck`, `pnpm verify:fast`, and `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-511-state-with-lock-symlink-reentry-self-deadlocks`
- change_count: 1
- this_change: `fix-state-lock-canonical-reentry`
- carried_issues: none
- why_this_many: standalone `withLock` physical-path canonicalization bug in `lib/state.mjs`.
- not_split_because: single-function fix with one regression boundary.
- landing_order: 1. `state.mjs` canonical `heldLocks` key; 2. regression test in `lock-internals.spec.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.mjs`
- seam: state
- bounded question: Does `withLock` recognize same-process re-entry across symlink aliases without relaxing cross-process locking?
- adjacent contracts: `run/protocol::state.json has one atomic writer with bounded lock wait`
- evidence seam: `withLock`
- not in scope: symlinked `caseFiles` containment checks (`lib/paths.mjs` / `lib/read.mjs`).
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/state.mjs`
- discovery entry: `tests/lib/run/lock-internals.spec.mjs`
- earliest capture layer: `.spec.mjs` (`withLock` re-entry)
