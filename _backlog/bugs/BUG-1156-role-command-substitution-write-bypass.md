---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-shell-guard-truth
family: host-role-isolation-boundary
---

# BUG-1156: Role guard never scans command-substitution bodies: Lead writes VALIDATE.md via echo $()

## 症状

`echo $(echo pwned > pev/a/iter-1/VALIDATE.md)`：`answersWriteDecision` null、`evaluateHostToolGuard`
ALLOWED；`/bin/bash -c` 把 `pev/a/iter-1/VALIDATE.md` 写成 `pwned\n`。期望 deny：
`openspec/specs/agent/orchestration/spec.md` 说 lead 从不写 `VALIDATE.md` / `panel/verdicts/*.json`。

```text
shellStatements: [["echo","$(echo pwned > pev/a/iter-1/VALIDATE.md)"]]
hasOpaqueShellMetasyntax: false ; shellWriteTargets: []
answersWriteDecision: null ; evaluateHostToolGuard: ALLOWED
bash oracle changed target: true "pwned\n"
```

## 根因

`evaluateLeadBoundary`（`hitl/role-guard.ts`）依赖 `scanShellWriteTargets`；`shellWriteTargetsFrom`
（`lib/shell.ts`）只遍历 `shellStatements`，从不递归 `$(...)` / backtick。`shellStatements` 把 substitution
保持成一个 quoted word，scan 返回 `[]`。egress 会递归 substitution body 但只在 body 提到
`PROTECTED_WRITE_FILES` 时 flag；`VALIDATE.md` / `panel/verdicts/*.json` 不在其中，所以也放行。
边界：`tee $(echo panel)/verdicts/x.json`（路径里 substitution，BUG-916）仍被拦；
substitution body 写 `state.json` 被 egress 的 nested-body scan 拦；只有 role-owned 路径写在 substitution body 内会漏。

owner: `packages/bizsim-pack/src/hitl/role-guard.ts` + `lib/shell.ts`（`shellWriteTargetsFrom`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F4
```

## 本该红的检查

bash-differential 的 role-owned 样本只用「substitution 出现在路径里」；没有 role-guard 对
`$(...)` / backtick statement body 的用例。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: host-role-isolation-boundary
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— `echo $(echo x > pev/.../VALIDATE.md)` 必须被 role guard 拒。
- 保持绿色: 合法 Lead 写与已有 substitution-in-path 拦截不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/hitl/role-guard.ts`
- `packages/bizsim-pack/src/lib/shell.ts`
- 来源：Round 8 shell-egress hunter。
