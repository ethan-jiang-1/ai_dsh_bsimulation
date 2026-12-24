---
status: 修就绪
opened: 2026-12-25
severity: P0
source: contract
fix: round8-shell-guard-truth
family: host-grammar-parsegap
---

# BUG-1154: A heredoc marker inside a comment desyncs shellHeredocParts and skips the real heredoc's $(...) write

## 症状

`# <<'EOF'\ncat <<REAL\n$(echo pwned > state.json)\nREAL\n`：两个 guard 都 allow，`/bin/bash -c`
写 `state.json`。期望 deny（同 BUG-1153 的 host-boundary 契约）。

```text
shellStatements: [["cat","<<REAL"]]
shellHeredocParts: [{"body":"cat <<REAL\n$(echo pwned > state.json)\nREAL\n","quoted":true}]
hasOpaqueShellMetasyntax: false ; shellWriteTargets: []
answersWriteDecision: null ; evaluateHostToolGuard: ALLOWED
bash oracle changed target: true "pwned\n"
```

## 根因

`HEREDOC_MARKER` 逐 raw 行匹配、不看注释/引号。第一行是注释却产出一个 `quoted:true` heredoc part，
吃掉后面整条命令。egress 按 index 把 heredoc part 与 statement 配对（`heredocIndex`），假 part 对上了
真实的 `cat <<REAL` statement，于是真 body 的 command substitution 被跳过（`part.quoted` 为 true）。
同一 desync 也能用 here-string 行 `cat <<<"hello"` 触发（marker 匹配到 `<<<` 里的 `<<`），
`shellStatements` 随后跳过真 heredoc body，没有别的 reader 看见。边界：`shellStatements` 自己的
heredoc skip 是对的；只有并行的 `shellHeredocParts` 扫描不看引号/注释。

owner: `packages/bizsim-pack/src/lib/shell.ts`（`shellHeredocParts` / `HEREDOC_MARKER`）+
`hitl/egress.ts`（`heredocIndex` 配对）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F2
```

## 本该红的检查

BUG-915 的注释/heredoc 用例只在注释里放 apostrophe，从没有放 heredoc marker；
没有「注释/引号/`<<<` 里先出现一个 decoy `<<'EOF'` 再跟真 heredoc」的样本。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: host-grammar-parsegap
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 注释里的假 heredoc marker 不得改变真 heredoc body 的分析。
- 保持绿色: 注释里 apostrophe 的既有用例与普通 heredoc 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- `packages/bizsim-pack/src/hitl/egress.ts`
- 来源：Round 8 shell-egress hunter。
