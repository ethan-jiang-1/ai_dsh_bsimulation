---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-911: Bash brace expansion is not resolved: rm/tee/truncate on {s,}tate.json writes state.json

## 症状

CHARTER.md §2 "state.json is written by bsim only"; host-boundary "monotonically blocks unauthorized protected writes"; orchestration "lead never writes VALIDATE.md / panel/verdicts/*.json".

`rm {s,}tate.json` → guards ALLOW, real bash deletes state.json; `echo pwned | tee {s,}tate.json`, `truncate -s 0 {s,}tate.json` → state.json written/emptied. Role-owned: `echo pass | tee pev/a/iter-1/VALIDATE{.md,}`, `echo '{}' | tee panel/verdict{s,}/x.json` → guard allows, bash writes. Observed (T5-02a..e). A brace word in a redirection is not usable (bash "ambiguous redirect"); the bypass is operand position.

## 根因

`shellStatements` never brace-expands; `{s,}tate.json` stays one token. `namesProtectedFragment` strips braces and probes `s,tate.json` (no match), `writesUnresolvableTarget` is false and the echo/tee statement classifies `read`; `shellWriteTargets` resolves the literal path. Bash expands the operand to `state.json` + `tate.json`.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-02`

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` has glob and variable samples but no brace expansion sample; no unit test pins the brace probe or its negative boundary.

## 修复编组

- 编组: solo
- 不并组: T5-03/T5-07 — different bash expansion mechanisms

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: bash brace expansion of a protected path is denied by every shell guard
- 必须保持：Glob and literal protected paths stay denied; benign brace words stay allowed.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- `packages/bizsim-pack/src/hitl/egress.ts` (`namesProtectedFragment`)
- `packages/bizsim-pack/src/hitl/role-guard.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

