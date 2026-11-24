# Proposal: rerun-transaction-unroll

## Why

- `BUG-249`: `bsim rerun` rotated the eight iteration directories into `history/iter-<old>/` and copied fresh templates first, then called `mutateState`. BUG-235 made the rotation itself rollback-safe, but a failure *after* it — a `G18` frame symlink making `deriveCompass` throw — left the case half-rotated: the working directories gone, `state.json` unchanged, and a permanent `history/iter-<old>` collision that made every retry fail with `G20`.
- Shared contract: a rerun is one transaction. Either the rotation, `state.json`, and the derived compass commit together, or the iteration directories come back and the case stays retryable.

## 可观察断言

- 入口: `bsim rerun <runDir> --reason <text>`
- 看到: 轮转后 `mutateState`/`deriveCompass` 失败时，命令以非零退出，`reference` 目录（如 `assessment/ASSESSMENT.md`）仍在原位、`history/iter-<old>` 不存在、`iteration`/`revision` 未推进；修好原因后同一 `bsim rerun` 成功退出 `0` 并推进到下一迭代。
- 反例: 若断开 `rotation.undo()`，`tests/lib/run/failure-rerun.e2e.mjs` 的对应回归立即变红（`history/iter-0` 残留）。

## What Changes

- `packages/bizsim-pack/src/lib/write.mjs`: `rotateRunIterationDirs` returns `{ history, undo }`; the existing internal rollback becomes that same `undo` closure.
- `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`: on a `mutateState` failure, call `rotation.undo()` before rethrowing.
- `tests/lib/run/failure-rerun.e2e.mjs`: one permanent regression covering the untouched directories, the absent history dir, the unchanged state, and the successful retry.
- 明确不做：不改 `history` 冲突预检（BUG-235）、不改 `mutateState` 的 compass 顺序（BUG-239）、不改轮转集合。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: a rerun is one transaction over the iteration directories, `state.json`, and the derived compass.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`, `tests/lib/run/failure-rerun.e2e.mjs`
- Compatibility: a successful rerun behaves exactly as before; only a failed commit now unrolls.
- Acceptance: `node --test tests/lib/run/failure-rerun.e2e.mjs`, `backlog:prove-red BUG-249-rerun-unrolled-rotation-on-mutate-failure`, `verify:fast`.

## Decomposition

- source_issue: `BUG-249-rerun-unrolled-rotation-on-mutate-failure`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one contract: the rerun transaction.
- not_split_because: the rotation undo and the caller's commit are two halves of one transaction.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`
- seam: state
- bounded question: After a failed rerun commit, are the iteration directories, `state.json`, and the history directory exactly where they were, and is the same rerun retryable?
- adjacent contracts: `rotateRunIterationDirs` collision preflight (BUG-235), `mutateState` compass order (BUG-239), `withLock`.
- evidence seam: `tests/lib/run/failure-rerun.e2e.mjs`
- not in scope: rotation sets, collision preflight, state schema.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`
- discovery entry: `tests/lib/run/failure-rerun.e2e.mjs`
- earliest capture layer: `tests/lib/run/failure-rerun.e2e.mjs` (`e2e`)
