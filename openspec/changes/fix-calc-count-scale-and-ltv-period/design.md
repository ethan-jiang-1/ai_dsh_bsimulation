# Design

## Context

- Checked rejected: R-033 (fail closed on unit/scale/domain mismatches without silent dynamic rescaling).

## Goals / Non-Goals

- Goal: Reject scaled count units (`万人`, `K users`, `thousand customers`) via `COUNT_BASE_PIN` and non-monthly `arpu` (`EUR/year`, etc.) on `calc.ltv.v1`.
- Non-Goal: Dynamically rescale input values on behalf of callers.

## Decisions

- Add `COUNT_BASE_PIN` table covering `calc.human_efficiency.v1` (`headcount`), `calc.revenue.v1` (`customers`), and `calc.cac.v1` (`customers`).
- In `validateMetricUnits`, enforce `spec.period && spec.period !== 'month'` on `calc.ltv.v1` `arpu` alongside existing `MONETARY_BASE_PIN` checks.

## Alternatives

- Auto-scale `万人` / `K users` / `EUR/year`: rejected (violates R-033).
- Promote to openspec/rejected/: no (standard unit validation hardening within `artifacts/scenarios`)

## Risks / Trade-offs

- Low risk: periodless (`EUR`) and monthly (`EUR/month`) `arpu` plus unscaled count labels (`people`, `users`, `人`) continue passing cleanly.

## Migration Plan

none
