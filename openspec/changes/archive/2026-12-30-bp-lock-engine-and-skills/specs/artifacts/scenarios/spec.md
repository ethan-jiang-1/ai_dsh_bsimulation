## ADDED Requirements

### Requirement: Unified causal What-If v2 engine evaluates dimension-checked acyclic DAGs across four built-in analytical lenses

The `what-if` method (`bizsim-causal-what-if/2`, `scenarios/model.json`) SHALL evaluate `1..60` period causal DAGs in zero-dependency isomorphic TypeScript with strict dimensional algebra (`R-033`), acyclic within-period execution, `nodes <= 60`, `vital_lever <= 12`, closed `calc.causal_*.v2` lens IDs, Chinese formula projection, and blueprint omission checks.

#### Scenario: Three exploratory BPs compute deterministically across all four causal lenses and project Chinese formulas

- **WHEN** a `method_version: 2` case carrying a valid `bizsim-causal-what-if/2` document runs `bsim calc --project`, `bsim check --gate scenario`, and `brief-crosscheck`
- **THEN** forward comparison, tornado sensitivity, Goal-Seek (including on a `missing` target input and honest `unachievable_in_bounds`), and fixed-seed Monte Carlo (`P10`/`P50`/`P90` + Spearman variance share, bit-identical across runs) compute deterministically, `SCENARIOS.md` receives the Chinese formula table and scenario matrix, `conditional_refs` propagate transitively, and registered `calc.causal_*.v2` refs pass strict `DECISION.json` cross-checks

#### Scenario: Hostile DAGs, unit violations, missing forward inputs, and v1/v2 version drift fail closed

- **WHEN** a causal model contains a within-period cycle, mixed currencies, `万元`/scaled unit (`R-033`), rate-plus-stock addition, `customer + store`, `status: missing` in forward calc, `vital_lever > 12`, tampered `computed` output, unregistered `formula_ref`, or `state.simulation.method_version: 1` carrying a v2 document
- **THEN** `compileCausalModel`, `bsim calc`, `bsim check --gate scenario`, or `brief-core.ts` fails closed naming the exact structural, dimensional, basis, or version defect without mutating state

## MODIFIED Requirements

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
