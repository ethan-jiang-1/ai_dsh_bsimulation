---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-shell-guard-bash-semantics
family: round3-shell-guard-bash-semantics
---

# BUG-916: Lead role guard: shellWriteTargets resolves $(echo panel) and ${x:+x} literally, so Lead writes VALIDATE.md / panel verdicts

## 症状

openspec/specs/agent/orchestration/spec.md — "`lead` never writes `VALIDATE.md`/`panel/verdicts/*.json` ..."; "Host `ctx.tools.guard()` SHALL enforce role fences and H2 gating across `deliverables/FINAL*.md`."

Role-guard-only bypass (panel/verdicts and VALIDATE are not in PROTECTED_WRITE_FILES, so answersWriteDecision is null and only the role boundary can stop them): `echo '{}' | tee $(echo panel)/verdicts/x.json`, the backtick form, and `x=; echo '{}' | tee ${x:+x}panel/verdicts/x.json` → host guard ALLOW and bash writes `panel/verdicts/x.json`; `echo pass | tee $(echo pev/a/iter-1)/VALIDATE.md` and `${x:-pev/a/iter-1}/VALIDATE.md` → writes VALIDATE.md. Observed T5-07a..e.

## 根因

`shellStatements` splits on whitespace inside `$(...)` (the parenSubstDepth guard does not suppress the whitespace branch), so `tee $(echo panel)/verdicts/x.json` becomes `["tee","$(echo","panel)/verdicts/x.json"]`; shellWriteTargets yields `<case>/$(echo` and `<case>/panel)/verdicts/x.json`. `${x:+x}...` stays literal. The role regexes `PEV_VALIDATE_RE` / `PANEL_VERDICT_FILE_RE` do not match the relative paths, so evaluateHostToolGuard returns undefined.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-07` (Lead's `lead-probe-expansions.ts` shows the same four shapes).

## 本该红的检查

`tests/hitl/round1-host-guard-boundary.spec.ts` "shell target readers and runtime smells agree with the host fence" uses literal targets only; no expansion in a role-owned path. write-fence-matrix / host-role-guards have no shellWriteTargets expectation for `$(echo panel)` or `${x:+x}`. isProtectedBashWrite is true for T5-07c/d/e while the pre-execute guard allows → owner-pair divergence.

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫必须看到 bash 真正会执行的那个写目标：引号、展开、注释、脚本与重解析语义在放行前归约到同一写目标。
- 同组: BUG-910-ansi-c-nul-truncation-word-seal
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: a role-owned path built by command substitution or parameter expansion is denied to the Lead
- 必须保持：Literal role-owned writes remain denied; literal reads remain allowed.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/hitl/role-guard.ts`
- `packages/bizsim-pack/src/lib/shell.ts` (`shellWriteTargets`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

