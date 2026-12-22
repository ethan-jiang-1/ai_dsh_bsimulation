# Tasks

## 1. Lock fix and concurrent report isolation

- [x] 1.1 Narrow `checks/mutants/lock.ts` and `checks/mutants/run.ts` to lock only `--record-baseline` writes (atomic report/baseline writes); remove `activeMutantRun` aborts from `checks/verify/verify.ts` and `checks/test/run.ts`.
- [x] 1.2 Stage JUnit XML and `child-v8` per PID with atomic rename and `finally` cleanup in `checks/test/run.ts` and `checks/test/child-coverage.ts`.
- [x] 1.3 Update `tests/checks/test/mutant-lock.test.ts` and add concurrent report isolation coverage.

## 2. Worktree primitive and WIP-safe archive

- [x] 2.1 Implement `tools/dev/worktree.ts` (`pnpm wt create|list|clean`) and clean up the 3 orphaned worktrees under `runtime/tmp/`.
- [x] 2.2 Add `--isolated` support to `tools/openspec/archive-change.ts` and `{ includeUntracked?: boolean }` / `BSIM_CHANGE_SCOPE=committed` to `resolveChangeModifiedFiles` (`tools/backlog/card.ts`).
- [x] 2.3 Add `tests/checks/dev/worktree.test.ts` and tests for `--isolated` / `BSIM_CHANGE_SCOPE=committed`.
- [x] 2.4 Update `tools/dev/README.md` and `tests/checks/README.md`.

## 3. Sighting and verification

- [x] 3.1 Real entry: run `pnpm wt create`, verify `checkVendor`, `checkStaticShapesAsync({ noWrite: true })` (sighting), clean `git status`, and `pnpm wt clean` in `<= 15s` creation time (~10.5s APFS floor vs 56.6s `cp -al`).
- [x] 3.2 Falsifier: verify `verify`/`test` succeed with a live `runtime/mutants.lock`; verify `tests/checks/test/mutant-lock.test.ts` and `tests/checks/dev/worktree.test.ts` fail if lock abort or symlinked vendor dirtiness returns.
- [x] 3.3 Run `pnpm verify --strict-warnings && pnpm test:checks` and obtain independent `subagent:<id>` review.

## Delivery Record

- 外部行为: `runtime/mutants.lock` no longer blocks read-only `pnpm verify` or `pnpm test` (locked only for `--record-baseline` writes; `mutants.json` and `baseline.json` write atomically); `pnpm wt create|list|clean` builds vendor-coherent isolated worktrees under `runtime/tmp/wt-<name>` in ~10.5s (vs 56.6s `cp -al`, zero `TS2345` dual-realpath errors, clean `git status`) and cleaned 3 orphan worktrees; `checks/test/run.ts` stages `junit*.xml` and `child-v8-${pid}` per PID; `tools/openspec/archive-change.ts` supports `--isolated`; `tools/backlog/card.ts` `resolveChangeModifiedFiles` supports `{ includeUntracked?, scope? }` and `BSIM_CHANGE_SCOPE=committed`.
- 影响面: `checks/mutants/lock.ts`, `checks/mutants/run.ts`, `checks/verify/verify.ts`, `checks/test/run.ts`, `checks/test/child-coverage.ts`, `tools/dev/worktree.ts`, `tools/openspec/archive-change.ts`, `tools/backlog/card.ts`, `package.json`, `tools/dev/README.md`, `tests/checks/README.md`, `tests/checks/dev/worktree.test.ts`, `tests/checks/test/mutant-lock.test.ts`, `tests/checks/test/executed-guard.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/openspec/map-guard.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: concurrency lock false-block, worktree TS realpath split, shared report clobbering, and foreign-WIP archive contamination
- 选层理由: tooling/harness-only; `tests/checks/` exercises real git worktrees, lock files, JUnit/child-v8 staging, and `archive-change` directly at the lowest seam (`台阶: n/a`).
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings` (32/32 gates PASS, 0 warnings; also confirmed non-blocking with a live `runtime/mutants.lock`); `pnpm test:checks` (107 files / 898 tests PASS in 84.3s); `pnpm wt clean --stale` (removed 3 orphan worktrees); `pnpm wt create bench` (10874ms, `vendor=attached`); `checkStaticShapesAsync(wt, { noWrite: true })` sighting = `ok: true` (8246ms); independent review `subagent:0ab34a8a-8d80-48b8-9bdd-7920497df1c1` = `VERDICT: APPROVED` after 4 blocker fixes.
- 证据坐标: `tools/dev/worktree.ts`, `checks/mutants/lock.ts`, `checks/test/run.ts`, `tests/checks/dev/worktree.test.ts`, `tests/checks/test/mutant-lock.test.ts`, `tests/checks/test/executed-guard.test.ts`, `tests/checks/openspec/archive-change.test.ts`
- 先红检查: `mutant-lock.test.ts` asserts `verify.ts`/`run.ts` carry zero `activeMutantRun` aborts and `mutants/run.ts` locks only `--record-baseline`; `worktree.test.ts` asserts canonical path unity inside the worktree and clean root+vendor `git status`; `executed-guard.test.ts` asserts zero leftover staged `.tmp` JUnit files and isolated `childCoverageDir`; `archive-change.test.ts` asserts foreign untracked test exclusion under `includeUntracked: false` and `BSIM_CHANGE_SCOPE=committed`.
- 未执行的检查: `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:coverage`, `pnpm test:mutants` — not required for this tools/checks/harness change (no `packages/bizsim-pack/` code touched).

## Deviation Register

- none: scoped directly to Wave 1 issue `2026-12-22-closeout-isolation-and-lock-fix`.
