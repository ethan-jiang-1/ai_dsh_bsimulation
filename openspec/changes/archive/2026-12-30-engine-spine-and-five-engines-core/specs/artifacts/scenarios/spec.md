## MODIFIED Requirements

### Requirement: Simulation methods register isomorphically and declare case method in v12 state

Simulation methods SHALL register isomorphically across shared metadata, Node runtime, and generated `ENGINE.md` manifests (`what-if` v1 default), failing closed on duplicate, unknown, or drifted IDs. `bsim methods` SHALL list and describe methods with minimal JSON skeletons. Cases at v12+ SHALL record `simulation` while v11 runs resolve read-only to `what-if` v1, and all pipeline stages SHALL dispatch by method.

#### Scenario: Registered method dispatch, fail-closed rejection, and read-only v7-v11 compatibility

- **WHEN** a v14 case initializes with `--method what-if` versus an unknown method, a duplicate method ID is registered, or a v11 run without `simulation` undergoes `calc` or `scenario` gate checks
- **THEN** unknown or duplicate methods fail closed before writing, v14 records `simulation`, and v11 runs evaluate cleanly as `what-if` without mutating `state.json`

#### Scenario: Self-describing ENGINE.md manifests stay synchronized and expose bsim methods CLI

- **WHEN** `bsim methods --json` or `bsim methods --describe <id>` runs across all five registered methods versus when an `ENGINE.md` source drifts from generated manifests or its registered formulas
- **THEN** `bsim methods` returns deterministic metadata, SOP guides, and minimal valid JSON examples, while any manifest drift or symlink fails pack verification closed

#### Scenario: Open-closed pipeline dispatch handles cross-engine projection, panel, brief cross-check, rerun, and diff

- **WHEN** a case uses any registered method through `bsim calc --project`, `bsim panel brief`, `bsim brief --sync-facts`, `bsim rerun`, and `bsim diff`
- **THEN** every stage dispatches through the registered method without hardcoded two-method branches, `bsim rerun` snapshots `state.json` into history, and `bsim diff` compares metrics across method changes read-only

## ADDED Requirements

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
