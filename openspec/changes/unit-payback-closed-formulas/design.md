# Design

## Context

Deterministic software plane only (`packages/bizsim-pack/src/shared/what-if.ts`); zero model-visible prompt or preset edits and zero `node:*` imports.
- Checked rejected: R-032, R-033

## Goals / Non-Goals

- Goals: Add four deterministic unit-payback formulas to the single shared registry (`SHARED_FORMULAS`) with strict R-033 unit/scale/period/domain checks and zero client-side duplication; keep `formulaUnitError` below the cyclomatic complexity ceiling.
- Non-Goals: No specimen files, no HTTP routes, no `WhatIfLab` UI, no bilingual `studio.metric.*` client keys (Change 3), and no `mergeDriverDomain`/`isStepGridAligned` or `src/lib/methods/what-if.ts` declared-driver projection (Change 3, where both host and client consume them).

## Decisions

1. **Single-source closed formulas**: Register `calc.unit_contribution_after_fixed.v1` (`CNY/month`, 2dp), `calc.static_payback_months.v1` (`months`, 2dp), `calc.breakeven_daily_units.v1` (`units/day`, 0dp, ceiling), and `calc.target_payback_daily_units.v1` (`units/day`, 0dp, ceiling) in `SHARED_FORMULAS`, automatically reflected in `FORMULAS` (`src/lib/calc.ts`) and `WHAT_IF_FORMULAS` (`src/client/contract/what-if-calc.ts`). When monthly contribution is `<= 0`, `calc.static_payback_months.v1` returns `NaN` so host throws and client returns `null`.
2. **IEEE-754 safe ceiling**: `ceilExact` returns `0` for `value <= 0`, computes relative tolerance `1e-12 * Math.max(1, Math.abs(value))`, snaps to `nearest` only when `nearest > 0 && Math.abs(value - nearest) < tol`, and otherwise uses `Math.ceil(value)` so tiny positive fixed costs (`1e-10`) never round down to `0`.
3. **Fail-closed unit & domain validation (`R-033`)**: Factor `unitPaybackMoneyError`, `unitPaybackUnitError`, and `runwayUnitError` out of `formulaUnitError`. Reject non-empty currency-less money units, scaled units (`万元`, `kCNY`), mixed currencies, non-CNY fixed-currency `calc.unit_contribution_after_fixed.v1`, missing/non-monthly `monthly_fixed_cost`, period-carrying `capex`/`unit_price`, missing/non-daily `daily_units`/`operating_days`, non-monthly `target_payback_months`, non-ratio/percent `gross_margin`, non-finite inputs in `checkUnitPaybackCommon`, `operating_days` outside `(0, 31]`, `gross_margin` outside `[0, 1]` (or `(0, 1]` for break-even/target), and `target_payback_months <= 0`. Accept `cup|cups|杯` denominators and standalone `天`/`日`/`月`/`个月` while keeping ambiguous `¥` rejected.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `unitPaybackUnitError` | omitted unit string allowed only for unitless test calls | scaled (`万元`/`kCNY`), mixed currency, wrong period (`CNY/year`), or currency on count/margin → throws/returns error | existing 5 formulas unchanged | matching base currency + valid periods pass | pure stateless function | deterministic per call |
| `SHARED_DOMAIN_CHECKS` | missing parameter rejected before check | `NaN`, negative, `operating_days > 31`, `gross_margin > 1`, `target_payback_months <= 0`, or non-positive contribution in static payback → rejected | existing 5 formulas unchanged | café boundary inputs (`150/151`, `271/272`, `240`) evaluate cleanly | pure stateless function | deterministic per call |

## Alternatives

- Client-only payback formula helper: rejected (R-032/R-033/R-038 — duplicates math outside the single shared registry).
- Silent currency/scale conversion (e.g., auto-multiplying `万元` by `10000`): rejected (R-033 — masks declared-unit errors).
- Promote to openspec/rejected/: no (R-032 and R-033 already cover the forbidden routes)

## Risks / Trade-offs

- Exact floating-point edge cases near integer boundaries in `ceil`: mitigated by relative `1e-12 * Math.max(1, Math.abs(value))` epsilon (`nearest > 0`) and explicit `150`/`151`, `271`/`272`, and `1e-10` unit tests.
- `SHARED_FORMULAS` grows from 5 to 9 entries: parity tests and `docs/reference/extension-catalog.generated.md` are updated together.

## Migration Plan

none
