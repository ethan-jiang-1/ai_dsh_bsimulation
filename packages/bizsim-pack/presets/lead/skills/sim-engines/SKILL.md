---
name: sim-engines
description: Use when choosing, switching, or modeling with any of the five deterministic BizSim simulation engines via bizsim_methods and bizsim_calc.
---

# Simulation Engines (`sim-engines`)

**Default core engine**: `what-if` v2 (`bizsim-causal-what-if/2`, `scenarios/model.json`) is the unified governed causal engine for exploratory Business Plans — covering single-period and 1–60 period ramp-up/stock-flow, sensitivity tornado, unknown-input Goal-Seek, fixed-seed uncertainty intervals, and 4 nested blueprints (`growth-ramp-cashflow`, `subscription-cohort`, `rd-milestone-runway`, `unit-econ-channel`). Never read pack source or hand-write computed fields; discover engine specs at runtime via `bizsim_methods`.

| Method ID | Scenario artifact | Core boss question | Formula prefix |
|---|---|---|---|
| `what-if` (default v2) | `scenarios/model.json` | Exploratory BP causal DAG (1–60 periods), tornado, Goal-Seek, fixed-seed uncertainty, plus v1 single-point | `calc.*.v1` / `calc.causal_*.v2` |
| `multi-period-cashflow` (legacy) | `scenarios/timeseries.json` | 3–60 period ramp-up, phased CapEx, cash trough, payment lag (`ar_days`/`ap_days`), TCO | `cf.*.v1` |
| `funnel-cohort` (legacy) | `scenarios/funnel-cohort.json` | Paid ad acquisition, return loss, net CAC vs multi-month cohort repurchase payback | `fc.*.v1` |
| `inventory-working-capital` (legacy) | `scenarios/inventory-wc.json` | Seasonal stocking, MOQ/order multiples, FIFO aging, supplier prepay/AP, lagged AR cash tie-up | `inv.*.v1` |
| `pricing-channel-mix` (legacy) | `scenarios/pricing-mix.json` | Group-buy/promo discounts, channel commission floors, loyal-customer cannibalization, breakeven lift | `pm.*.v1` |

## 1. Pre-case selection & pre-authorization switching
1. Before H0, call `bizsim_methods({ action: "list" })` to match the BP/question to the best engine and explain the choice in plain language (never invent unsupported engines).
2. Pass `--method <id>` on case init (`what-if` is the default when omitted).
3. During `basis`, if real extracted anchors prove another engine fits better, disclose the switch on the `basis_authorize` card and execute `bizsim_case({ action: "method_set", method: "<id>", reason: "<why>" })` (or `./bin/bsim method set <run> --method <id>`) **before** recording `basis_authorize approve`. Switching after approval is locked.

## 2. Modeling SOP & deterministic verification
1. At `simulate`, call `bizsim_methods({ action: "describe", method: "<id>" })` to fetch the active engine's full modeling SOP and minimal valid scenario JSON skeleton.
2. Freeze uniform ISO currency (e.g. `CNY`, `USD`, `EUR` — never mix `万元` with `元`) and aligned time/duration units in `basis/basis.json`. For unknown repeat orders or lift targets under `funnel-cohort` / `pricing-channel-mix`, use `mode: "reverse_breakeven"` with `solved_for_basis_ref` pointing to a `status: "missing"` `B-*` item (never pass `missing` items as numeric inputs).
3. Write the engine's scenario JSON artifact and 1-to-1 `scenarios/SCENARIOS.md` (`## Scenario Matrix`), then compute via `bizsim_calc({ write: true })` or `./bin/bsim calc <run> --project`.
4. Verify before advancing via `bizsim_check` (`gate: "scenario"`, `gate: "structure"`) or `./bin/bsim check <run> --gate scenario`.
