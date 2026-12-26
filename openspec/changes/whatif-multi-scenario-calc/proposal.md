# Proposal: whatif-multi-scenario-calc

## Why

In `what-if` runs, `bsim calc` currently recomputes only the `base` snapshot in `scenarios/model.json.derived[]`; alternative scenarios (`upside`/`downside`) in `scenarios/SCENARIOS.md` are checked only for non-empty text, letting narrated outputs and deltas drift silently from the closed formulas.

## 可观察断言

- 入口: `bsim calc <run>`, `bizsim_calc`, `bsim check --gate scenario`, and `simulate` skill
- 看到: `scenarios/model.json.scenarios[]` stores deterministic `outputs`, `deltas`, and `conditional_refs` per scenario (or non-placeholder `uncomputed_reason`), and `v13` `scenario` gate reconciles `SCENARIOS.md ## Scenario Matrix` against recomputed values
- 反例: Fabricated `downside` output/delta in `SCENARIOS.md`, tampered `model.json.scenarios[]` output, non-empty `base.overrides`, ineligible 5-state override (`conflicting`/`stale`/`excluded`/`missing`/`blocked`), or missing `scenarios[]` on `v13` fails `bsim calc` or `bsim check --gate scenario`

## What Changes

- Add isomorphic `evaluateWhatIfScenarios` and `roundFormulaValue` in `packages/bizsim-pack/src/shared/what-if.ts`.
- Extend `runWhatIfCalc`, `commands/calc.ts`, `host/typed-tools.ts`, and `checkWhatIfScenario` to calculate, emit, and reconcile `scenarios/model.json.scenarios[]` and `SCENARIOS.md ## Scenario Matrix` (enforcing `scenarios[]` on `v13+`; `v7–v12` and `specimens/cafe-payback` stay exempt when `scenarios[]` is absent/empty).
- Enforce 5-state Basis admission (`eligibleBasisForCalc`), `DRIVER_DOMAIN_RULES`, unit consistency (`R-033`), and `conditional_refs` propagation across scenario `overrides`.
- Update `presets/lead/skills/simulate/SKILL.md` (body only, staying below 4,096 B) and `tests/helpers/bundle/assessment.ts` helper fixture.
- 明确不做：No Cockpit `WhatIfLab` UI preset capsules yet (deferred to Issue `05`), no `DECISION.json` cross-check (Change 3/3), no silent currency/unit conversion (`R-033`), and no mutation of `v7–v12` legacy runs (`R-028`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`: Require `v13+` `what-if` runs with derived metrics to declare and deterministically compute `scenarios/model.json.scenarios[]` (`overrides` or `uncomputed_reason`) and reconcile `SCENARIOS.md ## Scenario Matrix` outputs and deltas.
- `artifacts/basis`: Confirm scenario `overrides` obey the same 5-state Basis admission, duplicate rejection, domain/unit rules, and `conditional_refs` surfacing as `base` derived metrics.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/methods/types.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `snapshots/surface/assembled.json`, `tests/helpers/bundle/assessment.ts`, `tests/lib/method/whatif-scenarios.e2e.ts`
- Compatibility: `v7–v12` runs and bundled `specimens/cafe-payback` stay exempt when `scenarios` is absent or empty; any non-empty `scenarios[]` array is validated on all schema versions.
- Acceptance: `L0`/`L1` deterministic CLI/gate tests + `pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-26-02-numeric-truth-spine-v13`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Separates `contract` multi-scenario `what-if` engine from the two `protected` schema/crosscheck changes (`basis-single-source-v13` and `brief-four-way-crosscheck`).
- not_split_because: Shared evaluator, CLI/tool output, `scenario` gate reconciliation, and `simulate` skill instructions form one cohesive `what-if` multi-scenario contract.
- landing_order: `basis-single-source-v13` (archived) -> `whatif-multi-scenario-calc` -> `brief-four-way-crosscheck`

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/what-if.ts` and `packages/bizsim-pack/src/lib/methods/what-if.ts`
- seam: gate
- bounded question: How do `what-if` alternative scenarios compute deterministically and stay reconciled with `SCENARIOS.md ## Scenario Matrix` without breaking `v7–v12` runs?
- adjacent contracts: `eligibleBasisForCalc` (`artifacts/basis`), `CALC_TOOL_OUTPUT_SCHEMA` (`host/typed-tools.ts`), `simulate/SKILL.md` (`surface-audit`)
- evidence seam: `tests/lib/method/whatif-scenarios.e2e.ts`
- not in scope: `WhatIfLab` UI, `DECISION.json` 4-way cross-check, `multi-period-cashflow`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/what-if.ts`
- discovery entry: `bsim calc <run>` / `bsim check <run> --gate scenario`
- earliest capture layer: `tests/lib/method/whatif-scenarios.e2e.ts`
