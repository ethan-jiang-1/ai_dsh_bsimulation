# Proposal: fix-calc-count-scale-and-ltv-period

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

`validateMetricUnits` (`packages/bizsim-pack/src/lib/calc.mjs`) checked monetary currency and base scale only on monetary inputs (`MONETARY_BASE_PIN`), skipping magnitude scale checks on count parameters (`headcount` in `calc.human_efficiency.v1`, `customers` in `calc.revenue.v1` / `calc.cac.v1`) and skipping period validation on `calc.ltv.v1` `arpu` (`EUR/year` multiplied by `lifetime_months`) (`BUG-531`).

## 可观察断言

- 入口: `bsim calc` (`computeMetric` / `validateMetricUnits` in `packages/bizsim-pack/src/lib/calc.mjs`) and `checkScenario`.
- 看到: Scaled count units (`万人`, `K users`, `thousand customers`) and non-monthly `calc.ltv.v1` `arpu` units (`EUR/year`) fail closed with clear unit errors instead of silently computing off-by-12x..10,000x metrics.
- 反例: Reverting `COUNT_BASE_PIN` and the `calc.ltv.v1` period check in `calc.mjs` turns the regression test in `tests/lib/method/calc.spec.mjs` red.

## What Changes

- Add `COUNT_BASE_PIN` base-scale enforcement (`headcount`, `customers`) in `validateMetricUnits`.
- Enforce monthly or periodless `arpu` (`!spec.period || spec.period === 'month'`) for `calc.ltv.v1` in `validateMetricUnits`.
- 明确不做：Does not perform automatic unit or currency rescaling (R-033).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/calc.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible across unscaled count units and monthly/periodless `arpu`.
- Acceptance: `tests/lib/method/calc.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-531-calc-misses-count-scale-and-ltv-period`
- change_count: 1
- this_change: `fix-calc-count-scale-and-ltv-period`
- carried_issues: none
- why_this_many: Single contract fix inside `calc.mjs` `validateMetricUnits`.
- not_split_because: One owner function enforcing count scale and LTV period consistency.
- landing_order: Single landing on `packages/bizsim-pack/src/lib/calc.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/calc.mjs`
- seam: gate
- bounded question: Does `validateMetricUnits` fail closed on scaled count parameters and non-monthly `calc.ltv.v1` `arpu` units?
- adjacent contracts: `artifacts/scenarios`
- evidence seam: `tests/lib/method/calc.spec.mjs`
- not in scope: silent unit rescaling (forbidden by R-033)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/calc.mjs`
- discovery entry: `bsim calc` (`computeMetric`)
- earliest capture layer: L0 (`tests/lib/method/calc.spec.mjs`)
