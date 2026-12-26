# Proposal: unit-payback-closed-formulas

## Why

The [approved IA-1 card](../../../_backlog/issues/2026-12-26-ux-v9-first-run-trust-and-brand.md) requires native deterministic math (AC5) for the café unit-payback example (`44808 CNY/month`, `18.97 months`, `151 units/day`, `272 units/day`). The existing closed formula registry covers only SaaS/efficiency formulas (`revenue`, `cac`, `ltv`, `runway`, `human_efficiency`), so adding four closed unit-payback formulas under `artifacts/scenarios` closes the contract gap before mounting the read-only specimen in Change 3.

## 可观察断言

- 入口: `bsim calc` / `bsim check --gate scenario` invoking `calc.unit_contribution_after_fixed.v1`, `calc.static_payback_months.v1`, `calc.breakeven_daily_units.v1`, or `calc.target_payback_daily_units.v1`.
- 看到: Deterministic outputs (`44808 CNY/month`, `18.97 months`, `151 units/day`, `272 units/day` on `capex=850000`, `daily_units=240`, `unit_price=26`, `operating_days=30`, `gross_margin=0.64`, `monthly_fixed_cost=75000`, `target_payback_months=14`) shared identically across Node and client registries, plus natural café/Chinese unit support (`元/杯`, `杯/天`, `元/月`, `天`, `个月`, `比例`).
- 反例: Currency-less money units, missing periods, mixed currencies, scaled units (`万元`, `kCNY`), non-monthly fixed costs, non-daily unit counts, non-ratio margins, `operating_days > 31`, `gross_margin > 1`, `target_payback_months <= 0`, or non-positive contribution in `calc.static_payback_months.v1` fail closed.

## What Changes

- Register four closed unit-payback formulas in `packages/bizsim-pack/src/shared/what-if.ts` (`calc.unit_contribution_after_fixed.v1`, `calc.static_payback_months.v1`, `calc.breakeven_daily_units.v1`, `calc.target_payback_daily_units.v1`) with strict `DRIVER_DOMAIN_RULES`, `SHARED_DOMAIN_CHECKS`, `SHARED_METRIC_LABELS`, relative-epsilon `ceilExact`, `unitPaybackMoneyError`, and `unitPaybackUnitError`.
- Extract `runwayUnitError` to keep `formulaUnitError` within complexity budget; add `cup|cups|杯` denominators and standalone `天`/`日`/`月`/`个月` period matching in `unitVocabularyError`/`parseUnitSpec` while keeping `¥` rejected as ambiguous.
- Extend `tests/lib/method/calc.spec.ts`, `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `docs/architecture/simulation-method.md`, `docs/distribution/run-playbook.md`, and regenerate `docs/reference/extension-catalog.generated.md`.
- 明确不做：No bundled specimen, no HTTP route change, no client UI or bilingual `studio.metric.*` dictionary keys (shipped with `WhatIfLab` in Change 3), no shared driver-bound helpers (`mergeDriverDomain`/`isStepGridAligned`, deferred to Change 3 where both host and client consume them), and no `vendor/dsh` edits.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`

## Impact

- Owner files: `packages/bizsim-pack/src/shared/what-if.ts`, `docs/architecture/simulation-method.md`, `docs/distribution/run-playbook.md`, `docs/reference/extension-catalog.generated.md`, `tests/lib/method/calc.spec.ts`, `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`.
- Compatibility: Existing five formulas and unit validators keep identical behavior; zero breaking schema changes.
- Acceptance: AC5 formula contract verified via `calc.spec.ts`, `owner-pair-parity.spec.ts`, `cockpit-charts-whatif.spec.ts`, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-26-ux-v9-first-run-trust-and-brand`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Change 1 delivered brand/entries/static guide (`cockpit/ui`); Change 2 closes the AC5 closed-formula contract (`artifacts/scenarios`) within OpenSpec delta caps; Change 3 ships the bundled specimen, read-only routes, and native interactive `WhatIfLab` (`cockpit/projection`, `cockpit/ui`).
- not_split_because: The four unit-payback formulas, their R-033 unit/domain guards, and parity corpora form one cohesive registry addition.
- landing_order: brand-bilingual-and-anti-magic-hero → unit-payback-closed-formulas → native-readonly-specimen-case

## Change Focus

- primary owner: artifacts/scenarios
- seam: protocol
- bounded question: Can BizSim compute and validate the four café unit-payback formulas deterministically across Node and client registries while failing closed on unit, scale, period, and domain violations?
- adjacent contracts: `cockpit/ui` (Change 3 consumer).
- evidence seam: `tests/lib/method/calc.spec.ts`, `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `pnpm verify:closeout`.
- not in scope: Specimen bundle, HTTP routes, `GuidePage`, `WhatIfLab` UI, `vendor/dsh`.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: artifacts/scenarios
- discovery entry: `bsim calc` / `bsim check --gate scenario`
- earliest capture layer: `tests/lib/method/calc.spec.ts`
