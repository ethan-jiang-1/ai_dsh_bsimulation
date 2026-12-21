---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-922: bsim pack reports degraded:false for a brief the brief gate rejects on a stale digest

## 症状

openspec/specs/artifacts/decision-brief/spec.md — "Incomplete, legacy, or gate-rejected briefs SHALL degrade explicitly without inventing values".

After a new H2 (`candidate_disposition`) is recorded without re-rendering, `runGate(runDir,"brief").ok === false` (stale brief_digest + missing confirmed DEC-003), while `renderDecisionPack(runDir).degraded === false` and errors []. Observed after new H2: brief.ok=false ... pack.degraded=false pack.errors=[].

## 根因

`renderDecisionPack` only calls `validateBrief(brief, {runType, state})` and sets degraded from its errors (pack.ts L429-430); it never checks the two gate-only bindings: `brief_digest` (recomputed from briefDigest + dispositionSignature) and `checkConfirmedDecisions`.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-pack-stale-digest.ts`

## 本该红的检查

The BUG-759 regression only covers a stale `source_iteration` caught by validateBrief. Missing: `renderDecisionPack(runDir).degraded === !runGate(runDir,"brief").ok` after a post-render H2 / new confirmed decision.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/run.spec.ts :: renderDecisionPack degrades when the brief gate rejects a stale digest
- 必须保持：The normal clean pack and existing validateBrief degradation stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/pack.ts`
- `packages/bizsim-pack/src/lib/gates/brief.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

