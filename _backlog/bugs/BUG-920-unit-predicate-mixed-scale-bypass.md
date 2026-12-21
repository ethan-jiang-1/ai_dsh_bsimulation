---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-920: formulaUnitError/scenario gate accept mixed-currency and scaled units (EUR/USD, EUR m, EUR millions, EUR/1000)

## 症状

openspec/specs/artifacts/scenarios/spec.md — "… fail closed when declared input `unit` values mix currencies/scales or pass unscaled foreign/scaled units to fixed-currency formulas."

Set a Basis input unit to `EUR m`, `EUR millions`, `EUR/1000`, `EUR/USD` or `EUR USD` and point a calc.revenue.v1 derived metric at it: `formulaUnitError` is null and `runGate(runDir,"scenario").ok === true` with the wrong-magnitude value accepted. Observed all accepted.

## 根因

`parseUnitSpec` (shared/what-if.ts L185-197) uses `UNIT_CURRENCY_PATTERNS.find(...)` (first match only) and a fixed regex set for scales. A unit naming two currencies returns only the first; unenumerated scale spellings fall through to `scale: 'base'`. `formulaUnitError` compares only that single currency and scale.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-unit-scale-mixed.ts`

## 本该红的检查

`tests/lib/method/round1-numeric-truth.spec.ts` and `tests/contracts/cockpit-charts-whatif.spec.ts` pin a small list of accepted/rejected strings; no closed-vocabulary check ("unknown scale token ⇒ reject") and no multi-currency detection within one unit string.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: a unit naming two currencies or an unparsed scale token is rejected by the scenario gate
- 必须保持：Accepted unit spellings from BUG-850 stay accepted.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts`
- `packages/bizsim-pack/src/lib/gates/scenario.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

