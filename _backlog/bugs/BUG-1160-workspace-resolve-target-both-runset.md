---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-shell-guard-truth
family: workspace-boundary-missing
---

# BUG-1160: resolveTarget classifies a both-run-set-and-workspace directory as runSet, contradicting its own rule

## 症状

同时有 `runs/case-a/state.json` 与 root `.bizsim.json` 的 project：
`qualifiesAsRunSet` 与 `qualifiesAsWorkspace` 都为 true；`workspaceOfInput(project)` 正确返回
`{workspace: project, runSet: project/runs}`，但 `resolveTarget({explicit: project, …})` 返回
`{kind:'runSet', runSet: project}`。`lib/workspace.ts` 的注释说 “A directory that qualifies as both
stays a workspace”。若读路径用这个 classifier，会把 `project/` 当 run set 而忽略 `project/runs`。
（当前 `resolveTarget` 只见于 tests，无 src caller，所以是 latent 导出 API 缺陷。）

```text
qualifiesAsRunSet: true qualifiesAsWorkspace: true
workspaceOfInput: {"workspace":"…/project","runSet":"…/project/runs",...}
resolveTarget: {"kind":"runSet","runSet":"…/project",...}
```

## 根因

`lib/workspace.ts` 的 `resolveTarget` 先判 `qualifiesAsRunSet(resolved)` 就返回 `kind:'runSet'`；
`workspaceOfInput`/`refuseRunSet` 用的正确谓词是 `qualifiesAsRunSet && !qualifiesAsWorkspace`。
边界：只满足其一的目录分类不变。

owner: `packages/bizsim-pack/src/lib/workspace.ts`（`resolveTarget`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F8
```

## 本该红的检查

`tests/cli/workspace-resolve.spec.ts` 的 “a directory that qualifies as both stays a workspace”
只断言 `workspaceOfInput`，没断言 `resolveTarget`。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: workspace-boundary-missing
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— both 目录的 `resolveTarget.kind` 必须是 workspace。
- 保持绿色: 纯 run set / 纯 workspace 的分类不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/workspace.ts`
- 来源：Round 8 shell-egress hunter。
