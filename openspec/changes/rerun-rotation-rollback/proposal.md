# Proposal: rerun-rotation-rollback

## Why

- `BUG-235`: `rotateRunIterationDirs` in `packages/bizsim-pack/src/lib/write.mjs` did not preflight `history/iter-<old>` for existing directory/entry collisions and did not roll back already-renamed directories if `renameSync` or `cpSync` failed mid-loop, leaving `assessment/`/`candidates/` moved while later directories stayed at the case root.

## 可观察断言

- 入口: `bsim rerun <runDir> --reason "..."` / `rotateRunIterationDirs`
- 看到: 当 `history/iter-<old>` 中已存在碰撞子目录（或中途失败）时，`bsim rerun` 拒绝或回滚所有已移动目录，案例根目录所有目录与 `state.json` 保持完整不变。
- 反例: 若去掉碰撞预检与逆向回滚，`failure-rerun.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/write.mjs`: preflight `history/iter-<old>` for non-directory or child entry collisions before moving any directory, and roll back `moved`/`copied` entries on failure with `GrammarError(RULE.TRANSACTION, ...)`.
- `tests/lib/run/failure-rerun.e2e.mjs`: add `rerun leaves all iteration directories intact when history target already collides`.
- 明确不做：不改变无碰撞时的正常 `rerun` 归档布局与模板重置。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: require `rotateRunIterationDirs` to preflight archive target collisions and roll back partial moves on error (`G20`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/write.mjs`, `tests/lib/run/failure-rerun.e2e.mjs`
- Compatibility: normal `rerun` behavior unchanged; pre-existing collision fails cleanly with `G20`.
- Acceptance: `node --test tests/lib/run/failure-rerun.e2e.mjs`, `pnpm backlog:prove-red BUG-235-rerun-partial-rotation-on-collision`.

## Decomposition

- source_issue: `BUG-235-rerun-partial-rotation-on-collision`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `rotateRunIterationDirs` G20 transaction atomicity.
- not_split_because: single owner (`write.mjs#rotateRunIterationDirs`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/write.mjs`
- seam: state
- bounded question: Does `rotateRunIterationDirs` leave all run iteration directories and `history/iter-<old>` intact on collision or mid-loop rename failure?
- adjacent contracts: `rerun` command (`commands/rerun.mjs`), `M23` mutant.
- evidence seam: `tests/lib/run/failure-rerun.e2e.mjs`.
- not in scope: `withCaseMove` (`case-ops.mjs`), `mutateState` (`BUG-239`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/write.mjs`
- discovery entry: `tests/lib/run/failure-rerun.e2e.mjs`
- earliest capture layer: `tests/lib/run/failure-rerun.e2e.mjs` (`e2e`)
