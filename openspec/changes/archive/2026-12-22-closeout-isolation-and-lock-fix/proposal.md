# Proposal: closeout-isolation-and-lock-fix

## Why

Multi-session work on the shared checkout repeatedly blocked closeouts for reasons unrelated to the change being closed: a stale `runtime/mutants.lock` guard aborted read-only `verify`/`test` even though `test:mutants` already runs in detached worktrees, ad-hoc isolated worktrees took 56.6s (`cp -al node_modules`) and hit dual-realpath `TS2345` errors on `vendor/dsh`, concurrent test runs overwrote shared `junit*.xml` and `child-v8/` outputs, and `resolveChangeModifiedFiles` swept unrelated untracked files into active changes. Source card: `_backlog/issues/2026-12-22-closeout-isolation-and-lock-fix.md`.

## 可观察断言

- 入口: `pnpm verify`, `pnpm test:checks`, `pnpm wt create|list|clean`, and `pnpm openspec:archive <id> --isolated`
- 看到: A live `runtime/mutants.lock` no longer blocks read-only `pnpm verify`/`pnpm test`; `pnpm wt create` builds a clean isolated worktree in `<= 15s` (measured ~10.5s APFS floor vs 56.6s `cp -al`) that passes `checkVendor` and `checkStaticShapesAsync({ noWrite: true })` with clean `git status`; concurrent test runs stage reports per PID; `archive-change --isolated` and `BSIM_CHANGE_SCOPE=committed` prevent foreign untracked WIP from poisoning closeouts.
- 反例: Re-adding `activeMutantRun` abort in `verify.ts`/`run.ts` makes the lock non-blocking test fail; pointing `wt` at symlinked `lib/` instead of real directories breaks `vendor/dsh` `status --porcelain`.

## What Changes

- Narrow `checks/mutants/lock.ts` and `checks/mutants/run.ts` to lock only `--record-baseline` writes; write `runtime/reports/mutants.json` and `checks/mutants/baseline.json` atomically; remove `activeMutantRun` aborts from `checks/verify/verify.ts` and `checks/test/run.ts`.
- Add `tools/dev/worktree.ts` (`pnpm wt create|list|clean`) creating clean isolated worktrees under `runtime/tmp/wt-<name>` with a detached `vendor/dsh` submodule worktree and consistent real-directory ignored build/dep links; remove the three orphaned historical worktrees under `runtime/tmp/`.
- Isolate `junit*.xml` and `child-v8` per PID with atomic rename and `finally` cleanup in `checks/test/run.ts` and `checks/test/child-coverage.ts`.
- Add `--isolated` support to `tools/openspec/archive-change.ts` and `{ includeUntracked?: boolean }` / `BSIM_CHANGE_SCOPE=committed` scoping to `resolveChangeModifiedFiles` in `tools/backlog/card.ts`.
- 明确不做：不改 `packages/bizsim-pack/` 产品代码、不碰 `vendor/dsh/` 源码或 pin、不改 `verify:closeout` 路径分档（Wave 2 负责）、不放松任何基线。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/mutants/lock.ts`, `checks/mutants/run.ts`, `checks/verify/verify.ts`, `checks/test/run.ts`, `checks/test/child-coverage.ts`, `tools/dev/worktree.ts`, `tools/openspec/archive-change.ts`, `tools/backlog/card.ts`, `package.json`, `tools/dev/README.md`, `tests/checks/README.md`, `tests/checks/test/mutant-lock.test.ts`, `tests/checks/dev/worktree.test.ts`
- Compatibility: `checks/mutants/lock.ts` keeps all exported symbols backward-compatible; `childCoverageDir(root)` keeps its default path when `pid` is omitted; `resolveChangeModifiedFiles` keeps its default behavior unless `{ includeUntracked: false }` or `BSIM_CHANGE_SCOPE=committed` is set.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, and independent `subagent:<id>` review.

## Decomposition

- source_issue: `2026-12-22-closeout-isolation-and-lock-fix`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: One cohesive concurrency-isolation and lock-scope boundary so Waves 2–4 run cleanly inside isolated worktrees.
- not_split_because: The zombie lock, worktree primitive, per-PID report staging, and `--isolated` archive guard share the single invariant that concurrent sessions cannot corrupt each other's closeout.
- landing_order: 1/1

## Change Focus

- primary owner: `tools/dev/worktree.ts`
- seam: gate
- bounded question: Can concurrent sessions run `verify`, `test`, `test:mutants`, and `openspec:archive` without locking each other out, suffering TS dual-realpath drift, or absorbing foreign untracked WIP?
- adjacent contracts: `checks/mutants/lock.ts`, `checks/test/run.ts`, `tools/openspec/archive-change.ts`, `tools/backlog/card.ts`
- evidence seam: `tests/checks/dev/worktree.test.ts`, `tests/checks/test/mutant-lock.test.ts`, `tests/checks/openspec/archive-change.test.ts`
- not in scope: product code, `vendor/dsh`, `lane-router`/receipts (Wave 2), `pnpm closeout` orchestrator (Wave 3), telemetry/budgets/R-061 (Wave 4)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/dev/worktree.ts`
- discovery entry: `pnpm wt` / `pnpm openspec:archive --isolated`
- earliest capture layer: `tests/checks/dev/worktree.test.ts`
