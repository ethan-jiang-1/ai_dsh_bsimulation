# Design: fix-calc-zero-denominator-domains

## Context

`packages/bizsim-pack/src/lib/calc.mjs` (deterministic software plane) evaluates registered formulas (`FORMULAS`) after validating domain bounds in `DOMAIN_CHECKS`. Conforms to `artifacts/scenarios::Derived metrics use a registered formula`.

## Goals / Non-Goals

- Goals: Align `DOMAIN_CHECKS` conditions for `customers` (`calc.cac.v1`), `monthly_burn` (`calc.runway.v1`), and `headcount` (`calc.human_efficiency.v1`) with their declared `must be > 0` contracts using `<= 0`.
- Non-Goals: Disallowing `0` on numerator fields or multiplication-only inputs (`calc.revenue.v1` `customers`, `spend`, `cash`, `revenue`).

## Decisions

- Change the three denominator guards from `< 0` to `<= 0` so `computeMetric` rejects `0` with `parameter <name> must be > 0` before entering division (`Infinity`/`NaN`), matching `what-if-calc.mjs`.
- Keep arithmetic overflow coverage via `{ customers: 1e308, arpu: 10 }` in `calc.revenue.v1` so the `Number.isFinite(raw)` guard remains tested.

## Alternatives

- Throwing inside `compute()` on `=== 0`: duplicates error contracts when `DOMAIN_CHECKS` already owns parameter-level domain messages.

## Risks / Trade-offs

- Previously existing test lines in `calc.spec.mjs:39,42` tested the buggy `finite value` message; updating them to assert `must be > 0` eliminates the bug assertion without losing `Number.isFinite` test coverage.

## Migration Plan

`none`
