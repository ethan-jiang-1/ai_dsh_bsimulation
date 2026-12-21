---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-918: checkFinal resolves B-*/DEC-*/SRC-* and evidence files only inside ## Evidence map; ## Key judgments may cite anything

## 症状

openspec/specs/artifacts/decision-brief/spec.md — "Every `D-*` in the source map and `## Key judgments` SHALL exist and be `accepted`/`revised`; every `DEC-*` SHALL exist; every `B-*` SHALL resolve in `basis/basis.json`; every `SRC-*` in `basis/sources.json`; and every named evidence file SHALL exist inside the case."

A FINAL whose `## Key judgments` cites `B-999`, `DEC-999`, `SRC-999` or names `deliverables/missing-evidence.md` returns `{ok:true, errors:[]}`. Even inside the Evidence map a named `deliverables/missing-evidence.pdf` is never checked for existence (EVIDENCE_EXT suffix allowlist). Observed `[unknown B-*] final.ok=true brief.ok=true`, same for DEC/SRC/missing .md and .pdf; evidence-map missing .md is caught, .pdf is not.

## 根因

`checkFinal` calls `checkDids` on `## Key judgments` (final.ts L302-306) but never applies the other resolution predicates there — `referenceErrors` is invoked only per row of the `## Evidence map` table (final.ts L149-181). `extractEvidenceFiles` gates on the fixed suffix list `EVIDENCE_EXT = /\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)$/i` (final.ts L103).

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-final-keyjudgments-refs.ts`

## 本该红的检查

`tests/lib/gates/did-settlement.e2e.ts` only asserts D-* resolution for Key judgments and DEC-*/evidence resolution for the Evidence map table. Missing: a FINAL-wide reference witness and a negative for a named file with a non-allowlisted extension (.pdf, .xlsx, .html, …).

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/did-settlement.e2e.ts :: every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves
- 必须保持：Existing D-* and Evidence-map resolution errors stay red; valid FINAL stays green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

