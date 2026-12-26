# artifacts/scenarios Specification

## Purpose

Define the deterministic driver tree, scenario comparison matrix (`scenarios/SCENARIOS.md`), and closed formula calculator (`scenarios/model.json`, `bsim calc`) separate from the Basis ledger (`artifacts/basis`).

## Requirements

### Requirement: Scenarios include a base and an alternative

`scenarios/SCENARIOS.md` SHALL include a `base` scenario plus either an alternative scenario or a non-placeholder `no_alternative_reason`, with `B-*` drivers, triggers, and human owners. On `v13+` runs with derived metrics (or any run with non-empty `scenarios[]`), `scenarios/model.json.scenarios[]` SHALL match `## Scenario Matrix` 1-to-1 (case-insensitive); `base` omits `overrides`, and alternatives declare `overrides` or non-placeholder `uncomputed_reason`.

#### Scenario: Base plus alternative or explained base-only matrix passes while unexplained base-only fails

- **WHEN** `SCENARIOS.md` contains a base plus alternative (or base with `no_alternative_reason`), triggers, human owners, and `B-*` drivers versus a base-only matrix lacking `no_alternative_reason`
- **THEN** the complete matrix passes `bsim check --gate scenario`, while missing reasons, drivers, triggers, or owners fail naming the gap

#### Scenario: v13 Scenario Matrix reconciles 1-to-1 with model.json scenarios while v12 stays exempt

- **WHEN** a `v13` `what-if` run omits `scenarios[]`, mismatches Matrix names, declares `base.overrides`, mixes `overrides` with `uncomputed_reason`, or writes a fabricated `downside` output/delta versus a `v12` run with empty `scenarios[]`
- **THEN** `v13` fails `bsim check --gate scenario` naming the mismatch while `v12` remains exempt

### Requirement: Derived metrics are computed, not narrated

Numeric scenario outputs SHALL be computed deterministically and recorded in `## Derived Metrics` (`metric_id`, `formula`, `input_basis_refs`, `output`) citing at least one `B-*`; prose SHALL NOT invent numbers. When no closed `calc.*` formula fits a non-SaaS case, `scenarios/model.json` MAY set `derived: []` with a substantive `derived_not_applicable_reason` paired with a non-placeholder disclosure in `SCENARIOS.md`.

#### Scenario: Computed metrics or explicit non-applicable disclosure pass while fabricated numbers or placeholders fail

- **WHEN** derived metrics cite formulas and `B-*` inputs, or a non-SaaS case explicitly discloses non-applicability in both `model.json` and `SCENARIOS.md`, versus leaving placeholders (`TBD`/`N/A`) or missing `B-*` inputs
- **THEN** valid metrics and honest disclosures pass `bsim check --gate scenario`, while ungrounded numbers or placeholder disclosures fail

### Requirement: Derived metrics use a registered formula

Every `## Derived Metrics` row SHALL use a registered `formula_ref` and matching `scenarios/model.json` entry; `bsim calc` and the scenario gate SHALL recompute `derived[]` and each declared `scenarios[]` entry's `outputs`, `deltas` vs `base`, and `conditional_refs`. Non-finite `calc.static_payback_months.v1` on non-`base` scenarios records `null` (unrecoverable); other non-finite results, unknown refs, arbitrary expressions, or Markdown/JSON mismatches SHALL fail.

#### Scenario: Registered formula matches computed output while unknown ref or narrated mismatch fails

- **WHEN** a row uses a registered formula (`calc.runway.v1`, `calc.human_efficiency.v1`, or unit-payback formulas) versus an unknown `calc.nope.v1` or mismatched Markdown output
- **THEN** matching registered calculations pass, while unknown refs or output mismatches fail naming the ref and values

#### Scenario: Multi-scenario calc writes deterministic outputs, deltas, and unrecoverable downside payback

- **WHEN** `bsim calc` runs on `base`, `upside`, and stressed `downside` `overrides` (plus a qualitative `uncomputed_reason` scenario) and `checkScenario` inspects `model.json` and `SCENARIOS.md`
- **THEN** `outputs`, `deltas`, `conditional_refs`, and unrecoverable `null` downside payback match across JSON, stdout, and Matrix cells, while tampered values fail closed

### Requirement: Deterministic calculator validates numeric Basis inputs

`bsim calc` and the scenario gate SHALL extract numeric `B-*` values from `basis/basis.json`, reject non-numeric, missing/extra, or non-finite values, enforce sign domains (`cash/spend/revenue/customers/arpu/lifetime/daily_units/price/fixed/capex >= 0`; `burn/headcount/days<=31/target > 0`; `margin in [0,1]`; strict denom `> 0`), and fail closed on currency, scale, period, fixed-currency, or non-positive payback mismatches.

#### Scenario: Non-numeric or missing Basis inputs fail with named parameter errors

- **WHEN** `bsim calc` runs against a `basis.json` containing rules/gaps or receives `null`, `""`, `true`, `[]`, or missing parameters
- **THEN** qualitative items are skipped safely during extraction and invalid formula parameters fail with explicit parameter diagnostics

#### Scenario: Mixed currencies, non-physical signs, or scaled precision-collapsing units fail closed

- **WHEN** `calc.runway.v1` receives `EUR` cash with `JPY/month` burn or negative `cash` and negative `monthly_burn`, or `calc.human_efficiency.v1` receives `M EUR` or `万元` revenue, or unit-payback formulas receive currency-less money units, missing periods, mixed currencies, scaled units (`万元`, `kCNY`), non-monthly fixed costs, non-daily counts, non-ratio margins, `operating_days > 31`, `gross_margin > 1`, `target_payback_months <= 0`, or non-positive contribution in `calc.static_payback_months.v1`
- **THEN** both `bsim calc` and `bsim check --gate scenario` fail closed naming the currency/scale mismatch, invalid parameter domain, or non-finite payback

### Requirement: Multi-period cashflow method computes deterministic trajectories and validates accounting conservation

The `multi-period-cashflow` method SHALL evaluate `3..60` monthly/quarterly trajectories in `scenarios/timeseries.json`, enforce `eligibleBasisForCalc` with `conditional_refs` parity and optional `assumptions_note`, emit `payback_kind` (`recovered|positive_from_start|unrecovered`, required `v13+`, `payback_period: null` unless recovered), clamp `arDaysDelta` to `[0,365]` on `ar_days > 0` periods, and fail closed on conservation or unit mismatches.

#### Scenario: Deterministic multi-strategy calculation and crux reference validation pass

- **WHEN** a case initialized with `multi-period-cashflow` runs `bsim calc`, validates `scenarios/timeseries.json` (`bizsim-timeseries/1`) and `scenarios/SCENARIOS.md` via `bsim check --gate scenario` and `structure`, and cites `cf.*.v1` in `DECISION.json`
- **THEN** all period trajectories satisfy ending-cash conservation, summary metrics match identical shared calculations, `scenario` and `structure` gates pass, and `DECISION.json` crux validation accepts `cf.*.v1` references

#### Scenario: Tampered conservation, missing strategy rows, or mixed currency/scale units fail closed

- **WHEN** `scenarios/timeseries.json` breaks `ending_cash[t] == ending_cash[t-1] + net_cash_flow[t]`, omits `computed` or a `Scenario Matrix` strategy row, mixes currencies or scaled units (`万元`, `M EUR`), or passes an unaligned period unit
- **THEN** calculation and `bsim check --gate scenario` fail closed naming the failing period, unit mismatch, or missing field without mutating `BASIS.md`

#### Scenario: Basis admission, honest payback_kind, clamped arDaysDelta, and optional assumptions_note

- **WHEN** a `v13+` `multi-period-cashflow` run references ineligible or `conditional` `B-*` items, has zero cumulative net outflow, applies extreme `arDaysDelta`, or sets `assumptions_note`
- **THEN** ineligible refs fail closed, `conditional_refs` propagate to metrics and `computed`, no-outflow emits `payback_kind: 'positive_from_start'` with `payback_period: null`, `arDaysDelta` clamps `[0, 365]` only on `ar_days > 0` periods, and `assumptions_note` round-trips cleanly

### Requirement: Simulation methods register isomorphically and declare case method in v12 state

Simulation methods SHALL register across shared metadata, Node runtime, and Cockpit `STUDIO_LABS` (with `what-if` v1 default), failing closed on duplicate or unknown IDs. New v12 cases SHALL record `simulation: { method, method_version }` while `v7..v11` runs resolve read-only to `what-if` v1 without mutation, and `calc`, `scenario`/`structure`, and Studio SHALL dispatch by method.

#### Scenario: Registered method dispatch, fail-closed rejection, and read-only v7-v11 compatibility

- **WHEN** a v12 case initializes with `--method what-if` versus an unknown method, a duplicate method ID is registered, or a `v7..v11` run without `simulation` undergoes `calc` or `scenario` gate checks
- **THEN** unknown or duplicate methods fail closed before writing, v12 records `simulation`, and `v7..v11` runs evaluate cleanly as `what-if` without mutating `state.json`
