---
status: 修就绪
opened: 2026-12-25
severity: P0
source: contract
fix: round8-shell-guard-truth
family: host-grammar-parsegap
---

# BUG-1155: shellHeredocParts trims <<- delimiter lines, ending the body early and dropping its command substitution

## 症状

`cat <<-EOF\n  EOF\n$(echo pwned > state.json)\nEOF\n`：两个 guard 都 allow，`/bin/bash -c` 写
`state.json`。bash 的 `<<-` 只剥前导 tab，`  EOF` 不是 delimiter；guard 却把它当结束符，body 变空，
永远看不到 `$(...)` 行。

```text
shellStatements: [["cat","<<-EOF"]]
shellHeredocParts: [{"body":"","quoted":false}]
hasOpaqueShellMetasyntax: false ; shellWriteTargets: []
answersWriteDecision: null ; evaluateHostToolGuard: ALLOWED
bash oracle changed target: true "pwned\n"
```

## 根因

`lib/shell.ts` 的 `shellHeredocParts` 用 `(lines[index] ?? '').trim() === delimiter` 判 body 结束；
`<<-` 只该 `replace(/^\t+/, '')`。`shellStatements` 的 `scanHeredocBody` 实现了正确规则，两个 reader
对同一条命令结论不同。行尾空格 delimiter（`EOF `）同样早结束。边界：plain `<<EOF` 与 tab-indented
`<<-` 仍正确。

owner: `packages/bizsim-pack/src/lib/shell.ts`（`shellHeredocParts`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F3
```

## 本该红的检查

bash-differential 完全没有 `<<-` body 样本，也没有 whitespace-padded delimiter 样本。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: host-grammar-parsegap
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— `<<-` 的空格/行尾空格 delimiter 不得提前结束 body。
- 保持绿色: tab-indented `<<-` 与 plain heredoc 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- 来源：Round 8 shell-egress hunter。
