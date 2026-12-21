---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-915: Comment and heredoc body text corrupt the quote state: an apostrophe there swallows the following write

## 症状

CHARTER.md §2 "state.json is written by bsim only"; host-boundary "monotonically blocks unauthorized protected writes".

`p=state\n# it's\necho pwned > $p.json` → `shellStatements` turns the comment's apostrophe into an opening single quote and swallows the rest as one giant word; guards ALLOW; bash writes state.json. Same for an apostrophe inside a heredoc body: `cat <<'EOF' > work/x\nit's\nEOF\np=state; echo pwned > $p.json`. Observed T5-06a..d; `shellWriteTargets` [] and `isProtectedBashWrite` false.

## 根因

`shellStatements` has no comment and no heredoc handling. In bash `#` at a word start runs to end-of-line and heredoc bodies are data; the tokenizer treats the apostrophe as a quote start. `shellStatements("p=state\n# it's\necho pwned > $p.json")` yields a single giant word instead of three statements.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-06`

## 本该红的检查

bash-differential has no comment sample and no heredoc-body quote sample (BUG-751's heredoc coverage is a python heredoc write, not quote desync). No shellStatements assertion that a # comment / heredoc body is skipped.

## 修复编组

- 编组: solo
- 不并组: T5-01..03 — different parser-state mechanism

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: a comment or heredoc body cannot hide a protected write from the shell guard
- 必须保持：Existing heredoc write samples and quoted strings keep their verdicts.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts` (tokenizer)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

