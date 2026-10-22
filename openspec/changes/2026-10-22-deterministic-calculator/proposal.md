# Proposal: 2026-10-22-deterministic-calculator

## Why

The `## Derived Metrics` table has a formula string and an output the model can
write freely; there is no calculator or registry. A model can write `D1 x 1.2`
and any number. `docs/design/30` still says “there is no calculator yet”.

## What Changes

- Add `src/lib/calc.mjs`: a closed registry of four pure formulas
  (`calc.revenue.v1`, `calc.cac.v1`, `calc.ltv.v1`, `calc.runway.v1`) with
  parameters, units, and decimals.
- Add `derived` to `scenarios/model.json`: each entry has `metric_id`,
  `formula_ref`, `inputs` (parameter → `B-*`), `output`, `unit`, `time_scope`.
- The Derived Metrics row names a `formula_ref`; the scenario gate computes from
  `B-*` values and compares the JSON and Markdown outputs and the unit.
- Add `bsim calc <run>`: read `model.json` + `basis.json`, compute, write the
  outputs back to `model.json`; never write state.
- Bump the run contract to v6; legacy runs keep the old formula-string check.
- 明确不做：no spreadsheet engine, no arbitrary expressions, no new host tool,
  no second machine view.

## Capabilities

### New Capabilities

- none: `scenario-model` owns the driver tree, scenarios, and derived metrics.

### Modified Capabilities

- `scenario-model`: a registered formula and a computed output.

## Impact

- Owner files: `src/lib/calc.mjs` (new), `gates/scenario.mjs`, `state.mjs` (v6),
  `scripts/bsim/commands/`, `scenarios/model.json` + `SCENARIOS.md` templates,
  the `basis`/`simulate` skills, docs, tests.
- Compatibility: new runs are v6; v0–v5 runs keep the old Derived Metrics check;
  no migration.
- Acceptance: unknown ref, missing input, non-numeric `B-*`, and output mismatch
  fail; a valid row and `bsim calc` pass.

## Decomposition

- source_issue: `2026-10-22-deterministic-calculator`
- change_count: 1
- why_this_many: the registry, the machine view, the gate, and the CLI are one
  numeric contract.
- not_split_because: a calculator without a gate is unused; a gate without a
  calculator cannot verify an output.
- landing_order: 1/1

## Change Focus

- primary owner: `scenario-model`
- seam: gate
- bounded question: can a derived number be narrated instead of computed?
- adjacent contracts: `simulation-basis` (B-* values), I7 (candidate KPI uses).
- evidence seam: `tests/lib/calc.test.mjs` and `tests/cli/calc.test.mjs`.
- not in scope: a spreadsheet, arbitrary expression parsing, a new tool.
- triggered policies: none: no policy file applies; this is the
  `scenario-model` numeric contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/calc.mjs`,
  `packages/bizsim-pack/src/lib/gates/scenario.mjs`,
  `packages/bizsim-pack/src/lib/state.mjs`,
  `packages/bizsim-pack/scripts/bsim/`, templates, skills, `docs/`.
- single home: `openspec/specs/scenario-model/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-deterministic-calculator.md`
- earliest capture layer: a unit test in `tests/lib/calc.test.mjs`
