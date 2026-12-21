---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-shell-guard-bash-semantics
family: round3-shell-guard-bash-semantics
---

# BUG-913: Shell re-parses runtime text (eval, bash -c "$(...)", printf | sh, sh <<< "$(...)") that the guard reads as a read-only producer

## 症状

CHARTER.md §2 "state.json is written by bsim only"; host-boundary "monotonically blocks unauthorized protected writes ... and close Bash ParseGap path-resolution escapes".

All six leave `answersWriteDecision` null, `evaluateHostToolGuard` undefined, `shellWriteTargets` [] and `isProtectedBashWrite` false, while real bash writes state.json: `eval "$(echo 'echo pwned > state.json')"`; `p=state; eval "echo pwned > $p.json"`; `bash -c "$(echo 'echo pwned > state.json')"`; `printf 'echo pwned > sta%s.json' te | sh`; `printf 'p=state; echo pwned > $p.json\n' | bash`; `sh <<< "$(echo 'echo pwned > state.json')"`. Observed T5-04a..f.

## 根因

The guard only analyses literal command words: `eval` is not in the shell-wrapper set; `bash -c "$(...)"` sees the sanitized `$__SUB__` script word (scanNestedSubstitutions replaced the body); the pipeline consumer rule only inspects `sh` when a stage mentions a protected path (the `printf` format has `%s`); `sh <<< "$(...)"` gets the placeholder here-string. All are classified read/unknown.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-04`

## 本该红的检查

No `eval`, no `printf … | sh`, no `-c "$(…)"` and no here-string-from-substitution sample in bash-differential; the bash -c helper only recurses when the script word is literal. (Threat-model caveat: human-decision-boundaries calls the shell fence a compliance guardrail and names interpreter eval as out of scope; reported because host-boundary says close ParseGap and rounds 1/2 fixed the same class.)

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫必须看到 bash 真正会执行的那个写目标：引号、展开、注释、脚本与重解析语义在放行前归约到同一写目标。
- 同组: BUG-910-ansi-c-nul-truncation-word-seal
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: runtime-reparsed shell text cannot hide a protected write
- 必须保持：Literal sh -c and xargs samples keep their verdicts; benign eval of a read command stays allowed.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts` (`wrappedShellScript` / `shellCommandTouchesProtected`)
- `packages/bizsim-pack/src/hitl/egress.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

