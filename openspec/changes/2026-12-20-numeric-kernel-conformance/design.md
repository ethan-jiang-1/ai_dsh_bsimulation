# Design

## Context

- Checked rejected: R-032/R-033/R-034; no new calculator formula or automatic scale conversion. The shared numeric module remains the single owner used by Node and browser.
- Cluster F is Round 1 C8: numeric kernel differential, overflow, and unit validation.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-850 | three periods `revenue: 1e307`; `"1,000"` / `"0x10"`; EUR vs ¥/month; `USDk`; LTV `years`; runway `M EUR` with blank burn | `cumulative_net_cash=NaN`; host/client parse divergence; four unit bypasses | `tests/lib/method/round1-numeric-truth.spec.ts` :: cashflow overflow, front/back numeric parsing, and formula units stay finite and equivalent |

## Goals / Non-Goals

- Goal: make overflow explicit, make host/client numeric parsing one function, and require consistent money/currency/period units at formula entry.
- Non-Goal: no formula registry change, no auto currency conversion, no numeric scaling normalization, no change to valid computational results.

## Decisions

1. **Overflow is an error, not `NaN`** — `roundCashflow2` checks `Number.isFinite` after rounding and throws a named overflow error. The public `evaluateCashflowModel` result union is unchanged, and malformed inputs fail via the existing throw channel.
2. **One strict decimal parser** — move `parseStrictNumeric` (and its two regexes) to `shared/what-if.ts`; `lib/calc.ts` imports and re-exports it for existing callers. `computeWhatIfMetric` calls this parser instead of `Number(rawVal)`, so comma grouping is accepted on both sides and hex/binary/octal are rejected on both sides.
3. **Unit checks fail closed at the same layer** — runway requires a recognized currency on any raw cash/burn unit and equal scale even when only one side is declared; pinned money params must have `spec.currency === expectedCurrency && spec.scale === 'base'`, catching `USDk` as unknown; LTV `lifetime_months` must be month-based (when given), with plural/alias parsing for `months`, `mo`, `years`, etc. Existing valid bases (`EUR`, `EUR/month`, `$100K` vs `$10K/month`, `months`) keep passing.
4. **Alias parsing is part of the contract** — period patterns accept plural and short forms. In particular bare `mo` is recognized as monthly; without that the new LTV check would reject the pre-existing what-if slider fixture that labels lifetime `mo`.

## Alternatives

- Promote to openspec/rejected/: no (existing `artifacts/scenarios` finite/unit contract)
- Not chosen: separate client parser duplication; it would recreate the PBT-2 divergence. Not chosen: clamping overflow to `Number.MAX_VALUE`; that hides a meaningless financial model instead of rejecting it.
- Not chosen: treating `USDk` as parseable USD scale K; it would conflict with the contract's fail-closed foreign/scaled currency rule for pinned formulas.

## Risks / Trade-offs

- Existing tests use large-but-finite inputs; no valid finite result changes. Overflow inputs now throw where they previously emitted non-finite summary values (intended).
- Stricter recognized-currency checks reject malformed unit text such as `USDk`; valid aliases (`日元/月`, `$`, `€`, `EUR/month`) remain accepted.
- Moving the parser to shared touches both browser and host import graphs; typecheck and the existing what-if contract suite cover parity.

## Migration Plan

none

## Open Questions

none
