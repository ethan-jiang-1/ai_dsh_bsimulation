---
name: sim-engines
description: Use when configuring, inspecting, or modeling with the unified causal what-if v2 BizSim simulation engine via bizsim_methods and bizsim_calc.
---

# Simulation Engines (`sim-engines`)

**Sole core engine**: `what-if` v2 (`bizsim-causal-what-if/2`, `scenarios/model.json`) is the single governed causal engine for exploratory Business Plans — covering single-period and 1–60 period ramp-up/stock-flow, sensitivity tornado, unknown-input Goal-Seek, fixed-seed uncertainty intervals, and 4 nested blueprints (`growth-ramp-cashflow`, `subscription-cohort`, `rd-milestone-runway`, `unit-econ-channel`). Never read pack source or hand-write computed fields; discover the engine spec at runtime via `bizsim_methods`.

| Method ID | Scenario artifact | Core boss question | Formula prefix |
|---|---|---|---|
| `what-if` (sole core v2) | `scenarios/model.json` | Exploratory BP causal DAG (1–60 periods), tornado, Goal-Seek, fixed-seed uncertainty, plus v1 single-point | `calc.*.v1` / `calc.causal_*.v2` |

## 1. Pre-case blueprint framing
1. Before H0, call `bizsim_methods({ action: "list" })` to confirm the active core engine (`what-if`) and select the matching blueprint (`growth-ramp-cashflow`, `subscription-cohort`, `rd-milestone-runway`, or `unit-econ-channel`).
2. `what-if` v2 is the default when `--method` is omitted on case init (legacy `what-if` v1 cases stay read-only compatible).

## 2. Modeling SOP & deterministic verification
1. At `simulate`, call `bizsim_methods({ action: "describe", method: "what-if" })` to fetch the full modeling SOP and minimal valid `scenarios/model.json` skeleton.
2. Freeze uniform ISO currency (e.g. `CNY`, `USD`, `EUR` — never mix `万元` with `元`) and aligned time/duration units in `basis/basis.json`. Keep `status: "missing"` items out of forward calculation and solve for them via `goal_seeks` when needed.
3. Write `scenarios/model.json` and 1-to-1 `scenarios/SCENARIOS.md` (`## Scenario Matrix`), then compute via `bizsim_calc({ write: true })` or `./bin/bsim calc <run> --project`.
4. Verify before advancing via `bizsim_check` (`gate: "scenario"`, `gate: "structure"`) or `./bin/bsim check <run> --gate scenario`.
