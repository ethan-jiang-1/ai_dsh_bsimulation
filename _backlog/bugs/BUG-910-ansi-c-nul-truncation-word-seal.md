---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-910: ANSI-C NUL truncation seals the whole word: bash keeps the adjacent suffix, guard loses it

## 症状

CHARTER.md §2 — "`<workspace>/runs/case-<slug>/state.json` is written by `bsim` only"; host-boundary — "close Bash ParseGap path-resolution escapes"; orchestration — "`lead` never writes `VALIDATE.md`/`panel/verdicts/*.json` ... `deliverables/FINAL.md` until H2".

`echo pwned > $'state\x00'.json`: `shellStatements` returns `[["echo","pwned",">","state"]]` (the `.json` suffix is dropped), `answersWriteDecision` null, `evaluateHostToolGuard` undefined, `shellWriteTargets` sees only `<case>/state`; real `/bin/bash -c` writes `state.json = pwned\n`. Also works for `$'pev/a/iter-1/VALIDATE\x00'.md` and `$'deliverables/FINAL\x00'.md` (role guard allows).

## 根因

`ansiCQuotedAt` marks the word `truncated` on a NUL escape and `shellStatements` sets `wordSealed = true` for the rest of the whole word (`lib/shell.ts`). Bash only truncates that ANSI-C segment and keeps concatenating adjacent literal text: `printf '%s' $'a\x00b'c` prints `ac`, so `$'state\x00'.json` is `state.json`. The guard token becomes `state`, which matches no protected name.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-01` (full harness: 34/34 bypass cases, 2/2 controls denied).

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` (BUG-880) only tests ANSI-C words whose escapes decode to a complete protected name (`$'state\x2ejson'`); no NUL escape, no word-level parity assertion for `$'a\x00b'c` → `ac`.

## 修复编组

- 编组: solo
- 不并组: BUG-880 (ANSI-C quoting), BUG-891 (line continuation) — new NUL-suffix mechanism

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: ANSI-C NUL truncation keeps the suffix bash concatenates
- 必须保持：Existing ANSI-C complete-name and line-continuation cases stay green; benign ANSI-C words stay allowed.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts` (`ansiCQuotedAt` / `wordSealed`)
- `packages/bizsim-pack/src/hitl/egress.ts`
- `packages/bizsim-pack/src/hitl/role-guard.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

