# Proposal: multi-period-cashflow-simulation-method

## Why

1. Real BP evaluations frequently need time-dimensioned cashflow modeling (cash trough amount and timing, peak funding need, payback period, ramp-up OpEx/CapEx, working capital lag, and multi-strategy TCO comparison) that single-point What-If formulas cannot represent.
2. Implementing a second concrete method end-to-end on Wave 2's three-layer `SimulationMethod` registry proves that engine computation, scenario gating, Cockpit Studio projection, and Lead guidance compose orthogonally with zero governance-kernel modifications and zero regressions on `what-if`.

## 可观察断言

- 入口: `bsim init --method multi-period-cashflow` / `bsim calc` / `bsim check --gate scenario`、Decision Studio 与按需技能 `multi-period-cashflow`
- 看到: 基于 `scenarios/timeseries.json`（`bizsim-timeseries/1`）确定性算出 3–60 期现金流轨迹与 `min_cash` / `cash_trough_period` / `peak_funding_need` / `payback_period` / `cumulative_net_cash` / `ending_cash` / `tco_total`，Cockpit Studio 通过 `STUDIO_LABS` 只读渲染多策略折线与指标对比并支持中英文参数试算，单位/币种冲突严格 fail-closed
- 反例: 若人为篡改 `timeseries.json` 某期 `ending_cash` 打破结转守恒或混入异币种 Basis 项，`bsim check --gate scenario` 与 `bsim calc` 立即报红并说明期望字段结构

## What Changes

- Register Method #2 (`multi-period-cashflow`, v1) across the shared pure engine, Node runtime/gate/projection/explain registry, and Cockpit Layer-1 `STUDIO_LABS` (`CashflowLab`), plus an on-demand Lead skill keeping total prompt budgets strictly inside limits.
- Support `DECISION.json#crux[].formula_ref` references to `cf.*.v1` cashflow metrics and keep existing `what-if` cases and `BASIS.md` (zero formulas) untouched.
- 明确不做：Monte Carlo probability distributions, standalone finance role presets, or Cockpit file-writing flows.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`: Add `multi-period-cashflow` deterministic time-series computation (`scenarios/timeseries.json`) and accounting-conservation scenario gate rules.
- `cockpit/ui`: Add read-only `CashflowLab` view dispatched via `STUDIO_LABS['multi-period-cashflow']` with bilingual `zh`/`en` copy and accessible SVG/lever controls.

## Impact

- Owner files: shared & Node `multi-period-cashflow` method modules, `cockpit/studio.ts`, `client/decision/cashflow-lab.tsx`, `client/decision/studio-labs.tsx`, bilingual dictionaries & CSS, Lead `multi-period-cashflow` skill, extension catalog & snapshots.
- Compatibility: `what-if` stays default (`state.json` v12) with zero changes to existing runs or formulas.
- Acceptance: Shared/Node math parity, conservation and currency/period unit fail-closed checks, bilingual accessible React Studio rendering, and full `what-if` non-regression.

## Decomposition

- source_issue: `2026-12-13-multi-period-cashflow-simulation-method`
- change_count: 1
- this_change: multi-period-cashflow-simulation-method
- carried_issues: none
- why_this_many: 1 vertical-slice contract change exercises all three layers of SimulationMethod end-to-end
- not_split_because: Splitting shared math, gate checks, and CashflowLab would create an incomplete method that cannot pass end-to-end verification
- landing_order: Wave 3 of 4 (validates Wave 2 extension seams before Wave 4 typed tools)

## Change Focus

- primary owner: packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
- seam: protocol
- bounded question: Does a full 3–60 period cashflow & TCO method integrate cleanly across shared math, CLI/gate/brief, Studio UI, and Lead skill without touching governance internals?
- adjacent contracts: run/state, artifacts/decision-brief, agent/orchestration, cockpit/projection
- evidence seam: in-process deterministic unit/gate/CLI/brief contract + React/Hooks Studio UI & surface bundle parity
- not in scope: Monte Carlo simulation, new preset roles, or host HTTP mutation routes
- triggered policies: `docs/engineering/code-discipline.md`, `docs/engineering/testing.md`, `CHARTER.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
- discovery entry: docs/reference/extension-catalog.generated.md
- earliest capture layer: in-process Vitest spec (shared math, gate, studio component)
