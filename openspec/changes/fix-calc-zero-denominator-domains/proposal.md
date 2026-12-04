# Proposal: fix-calc-zero-denominator-domains

## Why

`DOMAIN_CHECKS` in `packages/bizsim-pack/src/lib/calc.mjs` checks `< 0` instead of `<= 0` for `customers` (`calc.cac.v1`), `monthly_burn` (`calc.runway.v1`), and `headcount` (`calc.human_efficiency.v1`), allowing zero denominators to reach division and throw `did not produce a finite value` instead of the declared `parameter ... must be > 0` domain error (`BUG-467`).

## 可观察断言

- 入口: `computeMetric` / `bsim calc`
- 看到: Zero denominators (`customers: 0` in `calc.cac.v1`, `monthly_burn: 0` in `calc.runway.v1`, `headcount: 0` in `calc.human_efficiency.v1`) throw `parameter <name> must be > 0`, while zero numerators (`spend: 0`, `cash: 0`, `revenue: 0`) and `calc.revenue.v1` `customers: 0` still return `0`.
- 反例: reverting `<= 0` back to `< 0` makes `tests/lib/method/calc.spec.mjs` fail red.

## What Changes

- Tighten denominator guards in `DOMAIN_CHECKS` (`packages/bizsim-pack/src/lib/calc.mjs`) from `< 0` to `<= 0` on `calc.cac.v1` (`customers`), `calc.runway.v1` (`monthly_burn`), and `calc.human_efficiency.v1` (`headcount`).
- Update `tests/lib/method/calc.spec.mjs` assertions and add permanent regression test for zero denominators and zero numerators.
- 明确不做：不改变分子 `>= 0` 域约束、`calc.revenue.v1` 或客户端 `what-if-calc.mjs`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/calc.mjs`
- Compatibility: callers see consistent `parameter ... must be > 0` domain errors instead of division-overflow errors; valid zero numerators remain unchanged.
- Acceptance: `tests/lib/method/calc.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-467-calc-domain-checks-allow-zero-denominators`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single contract fix inside `DOMAIN_CHECKS` in `packages/bizsim-pack/src/lib/calc.mjs`.
- not_split_because: One strict-positivity domain boundary across the three division formulas.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/calc.mjs`
- seam: protocol
- bounded question: Does `DOMAIN_CHECKS` enforce the declared `must be > 0` constraint for every division denominator without blocking valid zero numerators?
- adjacent contracts: `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`
- evidence seam: `tests/lib/method/calc.spec.mjs`
- not in scope: unit scaling, rounding decimals, formula additions
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/calc.mjs`
- discovery entry: `bsim calc`
- earliest capture layer: `tests/lib/method/calc.spec.mjs`
