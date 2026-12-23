---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1078: assertWorkspace and assertWorkspaceBoundary permit workspace containing DSH_HOME

## 症状

`assertWorkspace` and `assertWorkspaceBoundary` accept a workspace directory that contains `DSH_HOME` (`ws` holding `ws/dsh-home`), contradicting `doctor.ts` which rejects it as a `workspace-boundary` error.

## 根因

`packages/bizsim-pack/src/lib/workspace.ts` (`refuseProtected`) checks `insidePath(homeRoot, target)` (workspace inside home) but never checks the converse `insidePath(target, homeRoot)` (home inside workspace). Boundary: unrelated sibling directories stay allowed.

## 复现

With `ws="$tmp/ws"` and `home="$tmp/ws/dsh-home"`:
- `assertWorkspace(ws, { home })` → returned `.../ws` (PASS)
- `assertWorkspaceBoundary(ws, { home })` → returned `.../ws` (PASS)
- `doctor.run({ flags: { home, workspace: ws, "no-port": true, json: true } })` → exit `1`, `workspace-boundary: ok: false ("home ... is inside the workspace ...")`

## 本该红的检查

缺少 `assertWorkspace` 与 `doctor` `workspace-boundary` 的 owner-pair 一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/workspace.spec.ts（待修时落测） :: `refuses workspace directories containing DSH_HOME`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/workspace.ts` (`refuseProtected`, `assertWorkspace`, `assertWorkspaceBoundary`)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (对照 owner)
- 来源：Round 7 Hunter #2。
