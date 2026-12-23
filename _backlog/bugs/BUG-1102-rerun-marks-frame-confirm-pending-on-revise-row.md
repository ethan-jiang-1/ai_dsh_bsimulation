---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1102: bsim rerun renders CURRENT.md as H0 confirmed when archived frame_run row is revise/reject

## 症状

When `history/iter-0/decisions/DECISIONS.md` contains only a confirmed `frame_run` with option `revise` or `reject`, `bsim rerun` treats it as `frame_run confirm` and renders `CURRENT.md` as if H0 were confirmed.

## 根因

`packages/bizsim-pack/src/lib/ledger.ts` (`archivedDecisionLines`) returns every confirmed `frame_run` row regardless of `option`, and `packages/bizsim-pack/scripts/bsim/commands/rerun.ts` turns `.length > 0` into `pending: { type: "frame_run", option: "confirm" }`. Boundary: a carried `frame_run confirm` row continues carrying confirm state.

## 复现

Archived `history/iter-0/decisions/DECISIONS.md` with only `| DEC-001 | frame_run | intake | revise | none | user | confirmed | needs changes |`:
- `archivedDecisionLines(runDir, old, "frame_run")` returns that `revise` row (length 1).

## 本该红的检查

`bsim rerun` 测试未覆盖归档中只有 `frame_run revise`/`reject` 的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/cli/rerun.e2e.ts（待修时落测） :: `does not carry frame_run revise or reject as confirm on rerun`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `packages/bizsim-pack/src/lib/ledger.ts` (`archivedDecisionLines`)
- 来源：Round 7 Hunter #3。
