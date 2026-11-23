# Proposal: adopt-overlap-containment

## Why

- `BUG-229`: `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs` invoked `withCaseMove(...)` without `checkOverlap: true`. When the target workspace resided inside the source case (`<src>/subws`), `adopt` created `<src>/subws/runs/` and recursively copied `.adopt-*` into itself until `ENAMETOOLONG`.

## 可观察断言

- 入口: `bsim adopt <caseDir> --workspace <caseDir/subws> [--move]`
- 看到: 命令在创建 `subws/runs` 与拷贝前退出 `2` 并提示 `the target is inside the source`，源案例保持完整且不创建 `subws/runs`。
- 反例: 若从 `adopt.mjs` 的 `withCaseMove` 移除 `checkOverlap: true`，`adopt.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`: pass `checkOverlap: true` to `withCaseMove`.
- `tests/cli/adopt.e2e.mjs`: add `adopt refuses when target workspace is inside source case`.
- 明确不做：不更改无父子重叠关系下的正常 `adopt` / `adopt --move` 行为；不在 `adopt` 添加 `destructive: true` 以免与 DSH home 边界检查所需的环境变量解析冲突。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: require `bsim adopt` to enable `checkOverlap: true` in `withCaseMove` so overlapping source and target directories are rejected before creating `runs/`.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `tests/cli/adopt.e2e.mjs`
- Compatibility: non-overlapping `adopt` and `adopt --move` unchanged.
- Acceptance: `node --test tests/cli/adopt.e2e.mjs`, `pnpm backlog:prove-red BUG-229-adopt-missing-overlap-check`.

## Decomposition

- source_issue: `BUG-229-adopt-missing-overlap-check`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `adopt` overlap check.
- not_split_because: `withCaseMove` and `migrate-case` already enable `checkOverlap: true`; only `adopt.mjs` omitted it.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`
- seam: protocol
- bounded question: Does `bsim adopt` refuse overlapping source/target paths before creating `runs/`?
- adjacent contracts: `withCaseMove` (`case-ops.mjs`), `migrate-case` (`migrate.mjs`).
- evidence seam: `tests/cli/adopt.e2e.mjs`.
- not in scope: `restore` (`BUG-245`), `run-settings` (`BUG-234`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`
- discovery entry: `tests/cli/adopt.e2e.mjs`
- earliest capture layer: `tests/cli/adopt.e2e.mjs` (`e2e`)
