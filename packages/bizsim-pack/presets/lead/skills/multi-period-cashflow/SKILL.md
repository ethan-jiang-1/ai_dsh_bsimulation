---
name: multi-period-cashflow
description: Use when a case uses multi-period-cashflow to model 3-60 period cashflows, troughs, payback, and strategy TCO in scenarios/timeseries.json.
---

# Multi-Period Cashflow Simulation

0. Initialize multi-period runs at creation via the installed profile CLI (see the `start` skill; `./bin/bsim` exists only after a case is created): `bsim init --workspace <ws> --bp <bp> --type <type> --method multi-period-cashflow`. Never embed formulas or time-series assumptions inside `basis/BASIS.md`.
1. Freeze `basis/basis.json` anchors with uniform currency, base scale (no `K`/`M`/`万元` mixing), and matching period unit (`month` or `quarter`), including the opening cash item and optional safety buffer item referenced via `B-*`.
2. Author `scenarios/timeseries.json` using schema `"bizsim-timeseries/1"` with `{ schema, currency, period_unit, horizon_periods, opening_cash_basis_ref, safety_buffer_basis_ref?, strategies }`:
   - `horizon_periods` must be an integer in `3..60`; periods per strategy must be contiguous `1..horizon_periods`.
   - `strategies` must include `"base"` and competing options (`id`, `label`, `basis_refs`, `periods`). Each period defines `{ t, revenue, gross_margin | cogs, fixed_opex, variable_spend?, capex?, ar_days?, ap_days? }` (`gross_margin` in `0..1` and `cogs >= 0` are mutually exclusive).
3. Author `scenarios/SCENARIOS.md` with a `## Scenario Matrix` table listing `base` and every strategy `id` from `timeseries.json`, each with non-placeholder `trigger` and `human_owner`.
4. Run `bizsim_calc({ write: true })` or `./bin/bsim calc <run> --project` to compute and write each strategy's deterministic `computed.series` (`cogs`, `gross_profit`, `ebitda`, `working_capital_delta`, `net_cash_flow`, `ending_cash`) and `computed.summary` (`min_cash`, `cash_trough_period`, `peak_funding_need`, `payback_period`, `payback_kind`, `cumulative_net_cash`, `ending_cash`, `tco_total`). Never hand-edit computed fields.
5. Verify before advancing phases via `bizsim_check` or `./bin/bsim check <run> --gate scenario` and `./bin/bsim check <run> --gate structure`.
6. In `assessment/DECISION.json`, `crux[].formula_ref` may cite `cf.min_cash.v1`, `cf.cash_trough_period.v1`, `cf.peak_funding_need.v1`, `cf.payback_period.v1`, `cf.cumulative_net_cash.v1`, `cf.ending_cash.v1`, or `cf.tco_total.v1`.
