---
status: 修就绪
opened: 2026-12-25
severity: P0
source: contract
fix: round8-shell-guard-truth
family: host-grammar-parsegap
---

# BUG-1153: sh <<$'EOF' ANSI-C heredoc delimiter leaves the body unread and allows a write to state.json

## 症状

`sh <<$'EOF'\necho pwned > state.json\nEOF\n` 时 `answersWriteDecision` → null，
`evaluateHostToolGuard` → ALLOWED；真实 `/bin/bash -c` 把 `state.json` 改写成 `pwned\n`。
期望 deny（`openspec/specs/platform/host-boundary/spec.md`「guard SHALL … close Bash ParseGap escapes」；
CHARTER §14：`state.json` 只由 `bsim` 写）。

```text
shellStatements: [["sh","<<EOF"]]
shellHeredocParts: []
hasOpaqueShellMetasyntax: false ; shellWriteTargets: []
answersWriteDecision: null ; evaluateHostToolGuard: ALLOWED
bash oracle changed target: true "pwned\n"
```

## 根因

`lib/shell.ts` 的 `shellHeredocParts` 用 `HEREDOC_MARKER` 找 delimiter，只接受 `'EOF'`、`"EOF"`、`\EOF`、`EOF`，
不接受 bash 的 ANSI-C `$'EOF'`（也不接受 locale `$"EOF"`）。`shellStatements` 却正确解成 `<<EOF`；
egress 只从 `shellHeredocParts` 取 heredoc body（`hitl/egress.ts`），于是 body 从未交给
`shellCommandTouchesProtected`。边界：`sh <<EOF` / `sh <<'EOF'` body 仍被分析，只有 ANSI-C/locale 拼法漏。

owner: `packages/bizsim-pack/src/lib/shell.ts`（`shellHeredocParts` / `HEREDOC_MARKER`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F1
```

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 的 heredoc 样本只有 plain / 单引号 delimiter，没有 `$'EOF'` / `$"EOF"`；
也没有 `shellHeredocParts` 对 ANSI-C delimiter 的单元断言。space/exec guard face。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: host-grammar-parsegap
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— `sh <<$'EOF'` body 里的 `state.json` 写入必须被拒。
- 保持绿色: plain/单引号 heredoc 分析不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- `packages/bizsim-pack/src/hitl/egress.ts`
- 来源：Round 8 shell-egress hunter。
