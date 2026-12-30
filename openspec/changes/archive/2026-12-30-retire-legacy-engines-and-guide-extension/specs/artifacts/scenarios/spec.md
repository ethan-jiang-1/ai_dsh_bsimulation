## REMOVED Requirements

### Requirement: Multi-period cashflow method computes deterministic trajectories and validates accounting conservation

**Reason**: Retired under Option B (`R-064`, `CHARTER.md` §18); unified causal `what-if` v2 (`bizsim-causal-what-if/2`) subsumes multi-period stock-flow trajectories, AR/AP lag, and payback evaluation.

**Migration**: New runs default to `what-if` v2 (`scenarios/model.json`); legacy v1 `what-if` runs stay readable.

### Requirement: Funnel-cohort method computes dual-axis acquisition, return loss, and reverse breakeven

**Reason**: Retired under Option B (`R-064`, `CHARTER.md` §18); acquisition/cohort mechanics run as transparent formulas on unified causal `what-if` v2 rather than a separate vertical engine.

**Migration**: Express funnel/cohort economics as `what-if` v2 nodes with `goal_seeks` for reverse breakeven.

### Requirement: Inventory working-capital and pricing channel-mix methods enforce accounting conservation and closed-form breakeven

**Reason**: Retired under Option B (`R-064`, `CHARTER.md` §18); working-capital and pricing-mix models run as transparent formulas on unified causal `what-if` v2 rather than separate vertical engines.

**Migration**: Express stocking, working-capital, and pricing-mix economics as `what-if` v2 nodes and blueprints.

## MODIFIED Requirements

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
