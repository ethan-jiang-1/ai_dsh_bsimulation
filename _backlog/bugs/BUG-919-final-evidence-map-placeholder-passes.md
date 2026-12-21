---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-919: A placeholder claim in ## Evidence map passes final and brief (and multi-line placeholders pass final)

## 症状

openspec/specs/artifacts/decision-brief/spec.md — "The `brief` gate SHALL reject placeholders (`TBD`, `TODO`, `...`, `<...>`, `Cited <ID>.`-only bodies, duplicate rows, column-name cells), …"; run/gates spec — "A gate goes red on placeholders, unresolved ids, and wrong file kinds".

Replace the Evidence map claim cell with `待定`, `...` or `<claim>`: both `runGate(...,"final")` and `runGate(...,"brief")` return ok:true. A two-line Chinese placeholder body in `## Open gaps` also passes final (brief fails it). `TBD.` is caught only by the global TBD/TODO regex. Observed `evidence-map claim "待定" -> final.ok=true brief.ok=true`; `open-gaps "待定\n待定" -> final.ok=true brief.ok=false`.

## 根因

`checkFinalSections` explicitly skips `Evidence map` and `Open gaps` (final.ts L214-222); `checkSourceMap` only tests `!claim` for emptiness (L169-170) and never calls `isPlaceholderText`. `checkBrief`'s placeholder-line scan is over the rendered `## Decision brief` region only and its FINAL-section scan also skips `Evidence map` (brief.ts L136-143). `isPlaceholderText(openGaps)` is applied to the whole multi-line body.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-final-evidence-placeholder.ts`

## 本该红的检查

`tests/lib/gates/bilingual-gates.spec.ts` covers only single-line placeholders in `## Open gaps`; no test feeds a placeholder claim to `## Evidence map` or a multi-line placeholder body to `## Open gaps` through checkFinal.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.ts :: a placeholder in the Evidence map claim cell fails final and brief
- 必须保持：Real claims and single-line placeholders keep their existing verdicts.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- `packages/bizsim-pack/src/lib/gates/brief.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

