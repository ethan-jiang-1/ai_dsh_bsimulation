---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-shell-guard-bash-semantics
family: round3-shell-guard-bash-semantics
---

# BUG-912: Bash locale quoting $"..." keeps the dollar sign in the guard token; bash drops it

## 症状

CHARTER.md §2 "state.json is written by bsim only"; host-boundary "close Bash ParseGap path-resolution escapes"; orchestration "lead never writes VALIDATE.md / panel/verdicts/*.json".

`echo pwned > $"state"$".json"` → guards ALLOW, real bash writes state.json; `echo pwned > $"CURRENT"$".md"` → CURRENT.md. Role-owned `$"panel/verdicts/x.json"`, `$"pev/a/iter-1/VALIDATE.md"` → host guard ALLOW, bash writes. The unsplit `$"state.json"` is caught only by the `.json` suffix heuristic; splitting the quote into two `$"…"` words avoids it. Observed T5-03a..d.

## 根因

Bash `$"..."` is locale-translation quoting: behaves like `"..."` (the `$` is not part of the word). `shellStatements` has no `$"` branch, appends the `$` literally and then treats the quote normally → token `$state$.json`; `expansionProbe` strips `$` and yields `$.json`, no protected match. `shellWriteTargets` resolves `<case>/$state$.json`.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-03`

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` covers '…', "…" and $'…' quoting but not bash's `$"…"` locale quoting; no shellStatements parity assertion (`$"state"$".json"` must become `state.json`).

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫必须看到 bash 真正会执行的那个写目标：引号、展开、注释、脚本与重解析语义在放行前归约到同一写目标。
- 同组: BUG-910-ansi-c-nul-truncation-word-seal
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: bash locale quoting of a protected path is denied by every shell guard
- 必须保持：Ordinary double-quoted and ANSI-C words keep their existing behaviour.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

