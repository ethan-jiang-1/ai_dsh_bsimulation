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

### Requirement: Simulation methods register isomorphically and declare case method in v12 state

Simulation methods SHALL register isomorphically across shared metadata, Node runtime, and `ENGINE.md` manifests with `what-if` v2 (`bizsim-causal-what-if/2`, `RUN_SCHEMA_VERSION = 14`, `DEFAULT_SIMULATION_METHOD_VERSION = 1` for omitted `v7..v11`) as the sole registered core engine, failing closed on duplicates, unknown methods, or drift. `bsim methods` SHALL expose metadata and JSON skeletons; v12+ states record `simulation`.

#### Scenario: Registered method dispatch, fail-closed rejection, and read-only v7-v11 compatibility

- **WHEN** a v14 case initializes with `--method what-if` versus an unknown or retired method (`multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`), a duplicate method ID is registered, or a v11 run without `simulation` undergoes `calc` or `scenario` gate checks
- **THEN** unknown, retired, or duplicate methods fail closed before writing, v14 records `simulation: { method: "what-if", method_version: 2 }`, and v11 runs evaluate cleanly as `what-if` v1 without mutating `state.json`

#### Scenario: Self-describing ENGINE.md manifests stay synchronized and expose bsim methods CLI

- **WHEN** `bsim methods --json` or `bsim methods --describe what-if` runs versus when `what-if/ENGINE.md` drifts from generated manifests or its registered formulas
- **THEN** `bsim methods` returns deterministic metadata, SOP guides, and minimal valid JSON examples (strictly `what-if` v2 with its 13 closed `formulaIds`), while any manifest drift or symlink fails pack verification closed

#### Scenario: Open-closed pipeline dispatch handles cross-engine projection, panel, brief cross-check, rerun, and diff

- **WHEN** a case uses `what-if` v1 or v2 through `bsim calc --project`, `bsim panel brief`, `bsim brief --sync-facts`, `bsim rerun`, and `bsim diff`
- **THEN** every stage dispatches through the registered method without hardcoded legacy branches, `bsim rerun` snapshots `state.json` into history, and `bsim diff` compares metrics read-only

### Requirement: Unified causal What-If v2 engine evaluates dimension-checked acyclic DAGs across four built-in analytical lenses

The `what-if` method (`bizsim-causal-what-if/2`, `scenarios/model.json`) SHALL evaluate `1..60` period causal DAGs in zero-dependency isomorphic TypeScript with strict dimensional algebra (`R-033`), acyclic within-period execution, `nodes <= 60`, `vital_lever <= 12`, closed `calc.causal_*.v2` lens IDs, Chinese formula projection, and blueprint omission checks.

#### Scenario: Three exploratory BPs compute deterministically across all four causal lenses and project Chinese formulas

- **WHEN** a `method_version: 2` case carrying a valid `bizsim-causal-what-if/2` document runs `bsim calc --project`, `bsim check --gate scenario`, and `brief-crosscheck`
- **THEN** forward comparison, tornado sensitivity, Goal-Seek (including on a `missing` target input and honest `unachievable_in_bounds`), and fixed-seed Monte Carlo (`P10`/`P50`/`P90` + Spearman variance share, bit-identical across runs) compute deterministically, `SCENARIOS.md` receives the Chinese formula table and scenario matrix, `conditional_refs` propagate transitively, and registered `calc.causal_*.v2` refs pass strict `DECISION.json` cross-checks

#### Scenario: Hostile DAGs, unit violations, missing forward inputs, and v1/v2 version drift fail closed

- **WHEN** a causal model contains a within-period cycle, mixed currencies, `万元`/scaled unit (`R-033`), rate-plus-stock addition, `customer + store`, `status: missing` in forward calc, `vital_lever > 12`, tampered `computed` output, unregistered `formula_ref`, or `state.simulation.method_version: 1` carrying a v2 document
- **THEN** `compileCausalModel`, `bsim calc`, `bsim check --gate scenario`, or `brief-core.ts` fails closed naming the exact structural, dimensional, basis, or version defect without mutating state
