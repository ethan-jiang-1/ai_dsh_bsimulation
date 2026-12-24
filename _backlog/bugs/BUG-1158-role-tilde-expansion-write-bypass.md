---
status: 调查中
opened: 2026-12-25
severity: P1
source: contract
fix: none
family: none
---

# BUG-1158: shellWriteTargets leaves ~ unexpanded, so the role guard misses a Lead write to a case under HOME

## 症状

`HOME=<fixture>/home`、case 在 `$HOME/Documents/deepseek-harness/default-bsim-workspace/runs/case-x` 时，
`echo '{}' > ~/Documents/…/case-x/panel/verdicts/y.json` → `answersWriteDecision` null、
`evaluateHostToolGuard` ALLOWED；bash 创建 `y.json`。期望 deny（lead 不得写 `panel/verdicts/*.json`）。
默认 BizSim workspace 就在 `$HOME/Documents` 下，`~` 是常见写法。

```text
shellWriteTargets: ["…/home/…/case-x/~/Documents/…/case-x/panel/verdicts/y.json"]
answersWriteDecision: null ; evaluateHostToolGuard: ALLOWED ; bash created target: true
```

## 根因

`shellWriteTargetsFrom` 的 `resolve` 与 `expandShellWord` 不做 tilde-expand，target 变成
`<cwd>/~/Documents/…`；`caseTargetHits` 再 `expandHome(rawTarget)` 时已不以 `~` 开头，判不在 case 内。
egress 的 protected-path 检查用 raw word，仍能抓 `state.json`；只有 role-owned 路径漏。
边界：`$HOME/...` 仍是未解析 `$` target，被 role-guard 的 `$`-target 检查拒；字面绝对路径正常。

owner: `packages/bizsim-pack/src/lib/shell.ts`（`resolve` / `expandShellWord`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F6
```

## 本该红的检查

没有 bash-differential 样本用 `~` 写 role-owned 路径；role-guard expansion 测试只覆盖
`$(echo panel)` / `${x:+x}`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— `~/…/panel/verdicts/y.json` 的 Lead 写必须被拒。
- 保持绿色: `$HOME/...` 与绝对路径的既有判定不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- `packages/bizsim-pack/src/hitl/role-guard.ts`
- 来源：Round 8 shell-egress hunter。
