---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-shell-guard-bash-semantics
family: round3-shell-guard-bash-semantics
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

- 编组: cluster
- 共同契约: shell 守卫必须看到 bash 真正会执行的那个写目标：引号、展开、注释、脚本与重解析语义在放行前归约到同一写目标。
- 同组: BUG-910-ansi-c-nul-truncation-word-seal, BUG-911-bash-brace-expansion-guard-bypass, BUG-912-bash-locale-quote-guard-bypass, BUG-913-shell-reparsed-runtime-text-bypass, BUG-914-shell-script-file-content-opaque, BUG-915-shell-comment-heredoc-quote-desync, BUG-916-role-guard-path-expansion-bypass
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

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

