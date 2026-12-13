# artifacts/scenarios Specification

## Purpose

Define the deterministic driver tree, scenario comparison matrix (`scenarios/SCENARIOS.md`), and closed formula calculator (`scenarios/model.json`, `bsim calc`) separate from the Basis ledger (`artifacts/basis`).

## Requirements

### Requirement: Scenarios include a base and an alternative

`scenarios/SCENARIOS.md` SHALL include a `base` scenario. Either at least one decision-relevant alternative scenario SHALL be present, or the `base` row SHALL carry a non-empty `no_alternative_reason`. Every driver SHALL cite a `B-*` reference and formula, and every scenario row SHALL name an observable trigger and a human decision owner.

#### Scenario: Base plus alternative or explained base-only matrix passes while unexplained base-only fails

- **WHEN** `SCENARIOS.md` contains a base plus alternative (or base with `no_alternative_reason`), triggers, human owners, and `B-*` drivers versus a base-only matrix lacking `no_alternative_reason`
- **THEN** the complete matrix passes `bsim check --gate scenario`, while missing reasons, drivers, triggers, or owners fail naming the gap

### Requirement: Derived metrics are computed, not narrated

Numeric scenario outputs SHALL be computed deterministically and recorded in `## Derived Metrics` (`metric_id`, `formula`, `input_basis_refs`, `output`) citing at least one `B-*`; prose SHALL NOT invent numbers. When no closed `calc.*` formula fits a non-SaaS case, `scenarios/model.json` MAY set `derived: []` with a substantive `derived_not_applicable_reason` paired with a non-placeholder disclosure in `SCENARIOS.md`.

#### Scenario: Computed metrics or explicit non-applicable disclosure pass while fabricated numbers or placeholders fail

- **WHEN** derived metrics cite formulas and `B-*` inputs, or a non-SaaS case explicitly discloses non-applicability in both `model.json` and `SCENARIOS.md`, versus leaving placeholders (`TBD`/`N/A`) or missing `B-*` inputs
- **THEN** valid metrics and honest disclosures pass `bsim check --gate scenario`, while ungrounded numbers or placeholder disclosures fail

### Requirement: Derived metrics use a registered formula

Every declared `## Derived Metrics` row SHALL name a closed-registry `formula_ref` (including `calc.human_efficiency.v1` in `CNY/person`) and a matching `scenarios/model.json` entry mapping parameters to `B-*` inputs. The scenario gate SHALL recompute from numeric Basis values and verify Markdown output, JSON output, and unit match; unknown refs, invalid parameters, arbitrary expressions, or output mismatches SHALL fail.

#### Scenario: Registered formula matches computed output while unknown ref or narrated mismatch fails

- **WHEN** a row uses `calc.runway.v1` or `calc.human_efficiency.v1` (`revenue=200000000`, `headcount=800` → `250000 CNY/person`) versus an unknown `calc.nope.v1` or a mismatched Markdown output
- **THEN** matching registered calculations pass, while unknown refs or output mismatches fail naming the ref and values

### Requirement: Deterministic calculator validates numeric Basis inputs

`bsim calc` and the scenario gate SHALL extract numeric `B-*` values from `basis/basis.json`, reject non-numeric, missing/extra, or non-finite values, enforce physical sign domains (`cash >= 0`, `monthly_burn > 0`, `customers > 0`/`>= 0`, `spend >= 0`, `revenue >= 0`, `headcount > 0`, `0 <= margin <= 1`, `lifetime_months >= 0`), and fail closed when declared input `unit` values mix currencies/scales or pass unscaled foreign/scaled units to fixed-currency formulas.

#### Scenario: Non-numeric or missing Basis inputs fail with named parameter errors

- **WHEN** `bsim calc` runs against a `basis.json` containing rules/gaps or receives `null`, `""`, `true`, `[]`, or missing parameters
- **THEN** qualitative items are skipped safely during extraction and invalid formula parameters fail with explicit parameter diagnostics

#### Scenario: Mixed currencies, non-physical signs, or scaled precision-collapsing units fail closed

- **WHEN** `calc.runway.v1` receives `EUR` cash with `JPY/month` burn or negative `cash` and negative `monthly_burn`, or `calc.human_efficiency.v1` receives `M EUR` or `万元` revenue
- **THEN** both `bsim calc` and `bsim check --gate scenario` fail closed naming the currency/scale mismatch or invalid parameter domain

### Requirement: Multi-period cashflow method computes deterministic trajectories and validates accounting conservation

The `multi-period-cashflow` simulation method SHALL deterministically evaluate `3..60` monthly or quarterly cashflow trajectories across `base` and competing strategies in `scenarios/timeseries.json`, compute registered `cf.*.v1` metrics identically across Node and client layers, and fail closed on conservation errors, missing `Scenario Matrix` entries, or currency/scale/period mismatches.

#### Scenario: Deterministic multi-strategy calculation and crux reference validation pass

- **WHEN** a case initialized with `multi-period-cashflow` runs `bsim calc`, validates `scenarios/timeseries.json` (`bizsim-timeseries/1`) and `scenarios/SCENARIOS.md` via `bsim check --gate scenario` and `structure`, and cites `cf.*.v1` in `DECISION.json`
- **THEN** all period trajectories satisfy ending-cash conservation, summary metrics match identical shared calculations, `scenario` and `structure` gates pass, and `DECISION.json` crux validation accepts `cf.*.v1` references

#### Scenario: Tampered conservation, missing strategy rows, or mixed currency/scale units fail closed

- **WHEN** `scenarios/timeseries.json` breaks `ending_cash[t] == ending_cash[t-1] + net_cash_flow[t]`, omits `computed` or a `Scenario Matrix` strategy row, mixes currencies or scaled units (`万元`, `M EUR`), or passes an unaligned period unit
- **THEN** calculation and `bsim check --gate scenario` fail closed naming the failing period, unit mismatch, or missing field without mutating `BASIS.md`
