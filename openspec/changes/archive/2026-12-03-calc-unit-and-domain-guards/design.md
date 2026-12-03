# Design

## Context

- Single owner: `packages/bizsim-pack/src/lib/calc.mjs` (`computeMetric`, consumed by `scripts/bsim/commands/calc.mjs` and `src/lib/gates/scenario.mjs`).
- Client mirror: `packages/bizsim-pack/src/client/what-if-calc.mjs` (`computeWhatIfMetric`, compiled to `packages/bizsim-pack/client/client.js`).

## Goals / Non-Goals

- Goal: Catch mixed currencies/scales, non-monthly burn periods, non-physical negative/out-of-range parameters, and scaled (`M EUR`/`万元`) inputs into base-currency formulas (`decimals: 0`) in one shared owner.
- Non-Goal: Perform implicit FX conversion or dynamic unit rescaling (which would mask inconsistent Basis units rather than enforcing ledger normalization).

## Decisions

- Add `DOMAIN` predicates per `FORMULAS` entry in `calc.mjs` (and mirror them in `what-if-calc.mjs` returning `null`): zero-divisor checks keep `"did not produce a finite value"` compatibility for existing tests, while `< 0` (or `margin > 1`) fails with a named domain error (`parameter <name> must be ...`).
- Add `basisUnits(items)` + `validateMetricUnits(formulaRef, inputUnits)` in `calc.mjs`, invoked automatically by `computeMetric(formulaRef, values, { inputUnits })` when `inputUnits` is provided:
  - Detect currency (`EUR`, `CNY`, `USD`, `JPY`, `GBP`, `HKD`, `SGD`, `CHF`) and magnitude scale (`M`/`million`/`百万`, `K`/`thousand`/`千`, `B`/`billion`, `万`, `亿`).
  - For `calc.runway.v1`: reject mismatched currencies or scales between `cash` and `monthly_burn`, and reject non-monthly `monthly_burn` periods (`/year`, `/quarter`, `/week`, `/day`) unless identical to `cash`.
  - For output-currency-pinned formulas (`calc.human_efficiency.v1` → `CNY`; `calc.revenue.v1`, `calc.cac.v1`, `calc.ltv.v1` → `EUR`): reject monetary inputs declaring a conflicting currency or non-base scale multiplier.

## Alternatives

- Dynamic rescaling (`M EUR` -> `EUR * 1e6`): rejected because `calc.human_efficiency.v1` also fixes output currency (`CNY/person`) and silent scaling masks unit inconsistency in `basis.json`.

## Risks / Trade-offs

- Existing unitless calls (`computeMetric(ref, { ... })` with no `inputUnits`) continue to skip unit checks while still enforcing physical sign domains.

## Migration Plan

- none
