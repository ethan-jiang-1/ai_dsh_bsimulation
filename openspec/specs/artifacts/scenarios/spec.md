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

Simulation methods SHALL register isomorphically across shared metadata, Node runtime, and `ENGINE.md` manifests (`what-if` v2 default; `RUN_SCHEMA_VERSION = 14`; `DEFAULT_SIMULATION_METHOD_VERSION = 1` for omitted `v7..v11`), failing closed on duplicates or drift. `bsim methods` SHALL expose metadata and JSON skeletons; v12+ states record `simulation`.

#### Scenario: Registered method dispatch, fail-closed rejection, and read-only v7-v11 compatibility

- **WHEN** a v14 case initializes with `--method what-if` versus an unknown method, a duplicate method ID is registered, or a v11 run without `simulation` undergoes `calc` or `scenario` gate checks
- **THEN** unknown or duplicate methods fail closed before writing, v14 records `simulation: { method: "what-if", method_version: 2 }`, and v11 runs evaluate cleanly as `what-if` v1 without mutating `state.json`

#### Scenario: Self-describing ENGINE.md manifests stay synchronized and expose bsim methods CLI

- **WHEN** `bsim methods --json` or `bsim methods --describe <id>` runs across all registered methods versus when an `ENGINE.md` source drifts from generated manifests or its registered formulas
- **THEN** `bsim methods` returns deterministic metadata, SOP guides, and minimal valid JSON examples (including `what-if` v2's 13 closed `formulaIds`), while any manifest drift or symlink fails pack verification closed

#### Scenario: Open-closed pipeline dispatch handles cross-engine projection, panel, brief cross-check, rerun, and diff

- **WHEN** a case uses any registered method (including `what-if` v1 or v2) through `bsim calc --project`, `bsim panel brief`, `bsim brief --sync-facts`, `bsim rerun`, and `bsim diff`
- **THEN** every stage dispatches through the registered method without hardcoded two-method branches, `bsim rerun` snapshots `state.json` into history, and `bsim diff` compares metrics across method changes read-only

### Requirement: Funnel-cohort method computes dual-axis acquisition, return loss, and reverse breakeven

The `funnel-cohort` method (`bizsim-funnel-cohort/1`, `scenarios/funnel-cohort.json`) SHALL separate unit-cohort payback (`m=1`, `payback_kind`, `cac_payback_month: null` unless `recovered`) from calendar cash, enforce per-cell and ratio-of-sums conservation, model repeat return recovery, emit `fc.*.v1`, and support `mode: reverse_breakeven` with `solved_for_basis_ref` verified `missing`.

#### Scenario: Multi-channel funnel-cohort enforces dual-axis and non-Simpson conservation

- **WHEN** a `funnel-cohort` case with distinct multi-channel AOVs, return rates, and `return_cogs_recovery_rate` runs `bsim calc` and `bsim check --gate scenario` versus a tampered cell or non-null `cac_payback_month` on an `unrecovered` cohort
- **THEN** valid multi-channel cohorts pass per-cell and ratio-of-sums conservation with exact `fc.*.v1` outputs and `conditional_refs` propagation, while tampered conservation or inconsistent `payback_kind` fails closed

#### Scenario: Reverse breakeven solves required repeat orders without admitting missing Basis items

- **WHEN** a `funnel-cohort` case sets `mode: "reverse_breakeven"` with `solved_for_basis_ref` naming a `status: "missing"` `B-*` item versus passing that missing `B-*` as a numeric input or targeting a non-missing item
- **THEN** valid reverse breakeven computes `fc.breakeven_repeat_orders_per_buyer.v1` (or `null` when repeat margin is non-positive), while passing `missing` into numeric inputs or targeting a non-missing `solved_for_basis_ref` fails closed

### Requirement: Inventory working-capital and pricing channel-mix methods enforce accounting conservation and closed-form breakeven

`inventory-working-capital` (`bizsim-inventory-wc/1`) SHALL enforce FIFO value conservation, supplier prepay/AP recursion, lagged AR, Horizon GMROI, signed working capital, and MOQ multiples (`inv.*.v1`). `pricing-channel-mix` (`bizsim-pricing-mix/1`) SHALL enforce directed `migrations[]`, `min_commission_per_order`, `*_ratio` units, and closed-form breakeven lift (`pm.*.v1`).

#### Scenario: Inventory working-capital validates FIFO value conservation, weekly lagged AR, Horizon GMROI, and MOQ

- **WHEN** an `inventory-working-capital` case runs on weekly or monthly periods with `opening_lots[]`, `ar_days > D`, prepayments, and MOQ multiples versus violating FIFO value conservation, non-multiple MOQ orders, or truncating negative working capital
- **THEN** valid models pass with conserved FIFO valuation, non-exploding lagged AR, non-annualized Horizon GMROI, and signed working-capital metrics, while any conservation, MOQ, or unit violation fails closed

#### Scenario: Pricing channel-mix validates closed-form breakeven invariance, directed migrations, and commission floors

- **WHEN** a `pricing-channel-mix` case evaluates promo discounts, `min_commission_per_order`, and directed `migrations[]` across varying assumed volume lifts versus violating net-contribution waterfall conservation, over-migrating units below zero, or reporting a breakeven lift on non-positive incremental margin
- **THEN** `pm.breakeven_volume_lift_ratio.v1` stays invariant to assumed lift with exact `breakeven_status` (`already_accretive|achievable|unachievable_negative_margin`) and negative-margin cell counts, while waterfall, migration, or unit violations fail closed

### Requirement: Unified causal What-If v2 engine evaluates dimension-checked acyclic DAGs across four built-in analytical lenses

The `what-if` method (`bizsim-causal-what-if/2`, `scenarios/model.json`) SHALL evaluate `1..60` period causal DAGs in zero-dependency isomorphic TypeScript with strict dimensional algebra (`R-033`), acyclic within-period execution, `nodes <= 60`, `vital_lever <= 12`, closed `calc.causal_*.v2` lens IDs, Chinese formula projection, and blueprint omission checks.

#### Scenario: Three exploratory BPs compute deterministically across all four causal lenses and project Chinese formulas

- **WHEN** a `method_version: 2` case carrying a valid `bizsim-causal-what-if/2` document runs `bsim calc --project`, `bsim check --gate scenario`, and `brief-crosscheck`
- **THEN** forward comparison, tornado sensitivity, Goal-Seek (including on a `missing` target input and honest `unachievable_in_bounds`), and fixed-seed Monte Carlo (`P10`/`P50`/`P90` + Spearman variance share, bit-identical across runs) compute deterministically, `SCENARIOS.md` receives the Chinese formula table and scenario matrix, `conditional_refs` propagate transitively, and registered `calc.causal_*.v2` refs pass strict `DECISION.json` cross-checks

#### Scenario: Hostile DAGs, unit violations, missing forward inputs, and v1/v2 version drift fail closed

- **WHEN** a causal model contains a within-period cycle, mixed currencies, `万元`/scaled unit (`R-033`), rate-plus-stock addition, `customer + store`, `status: missing` in forward calc, `vital_lever > 12`, tampered `computed` output, unregistered `formula_ref`, or `state.simulation.method_version: 1` carrying a v2 document
- **THEN** `compileCausalModel`, `bsim calc`, `bsim check --gate scenario`, or `brief-core.ts` fails closed naming the exact structural, dimensional, basis, or version defect without mutating state
