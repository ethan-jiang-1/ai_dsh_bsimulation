# Proposal: 2026-10-22-gate-contract-artifacts

## Why

The Basis and scenario gates accept artifacts that violate their own
requirements:

- `checkBasis` requires only `basis_id` and `source_ref`; role, value kind,
  materiality, use mode, status, and route can be blank. `basis.json` is checked
  only for `items` being an array, so a string item or an empty item passes.
  A live reviewed run (`acme-ai-cost`) has three conflict rows in a second
  Markdown table that the gate never reads, and several decision-critical
  `missing` rows whose route is `needs ...`, not `human_now`/`hard_stop`.
- `checkScenario` requires two scenario rows even though the spec allows a
  base-only scenario with a reason, and it has no `derived_metric` / formula
  check: a numeric output can be narrated in prose and still pass.

These are observable behavior gaps, not style.

## What Changes

- `basis.json` is the machine source: every item is an object with the same
  `B-*` id as the Markdown and non-empty role, source_ref, value_kind,
  materiality, use_mode, status, and route. Status is one of the six declared
  values; decision-critical missing/conflicting rows route `human_now` or
  `hard_stop`.
- The Markdown `## Basis Items` table must carry the same required columns and
  fill them; every Markdown B-* id appears in the JSON and vice versa. A
  conflict register may use a different human table, but its rows must still be
  full `basis.json` items.
- Scenarios require a `## Derived Metrics` table with metric_id, formula,
  input_basis_refs, and output; every row names a formula and at least one
  `B-*`.
- A base-only scenario is legal when its row carries a non-empty
  `no_alternative_reason`; otherwise at least one alternative is required.
- 明确不做：FINAL human row/open gaps and panel freeze (3/3); repairing live
  runs; adding a deterministic calculator.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `simulation-basis`: Basis machine/row semantics and the conflict register.
- `scenario-model`: base-only reason and derived-metric table.

## Impact

- Owner files: `src/lib/gates/basis.mjs`, `src/lib/gates/scenario.mjs`,
  `openspec/specs/{simulation-basis,scenario-model}/spec.md`,
  `docs/spec-trace.md`, `docs/design/30-simulation-method.md`,
  workspace templates `BASIS.md` and `SCENARIOS.md`,
  `tests/lib/{run,scenario}.test.mjs`, `tests/helpers/run.mjs`.
- Compatibility: stricter Basis validation will make `runs/acme-ai-cost`
  fail `--gate basis` on its `needs ...` routes; that is the intended exposure,
  not a silent grandfather. Scenario validation will make runs without a
  Derived Metrics table fail `--gate scenario`; the run manual and template
  gain the section.
- Acceptance: the new negative tests are red before the fix and green after;
  `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-22-gate-contract-residual`
- change_count: 3
- why_this_many: this change is the Basis/scenario artifact seam; the
  brief/panel content seam lands separately
- not_split_because: the Basis rows feed the scenario driver refs and both gates
  are verified by the same run fixture; splitting them would produce half-
  verified artifacts
- landing_order: 2/3 this change; 1/3 run-protocol is archived; 3/3
  `2026-10-22-gate-contract-brief-panel`

## Change Focus

- primary owner: the Basis and scenario gates plus their templates
- seam: gate
- bounded question: what makes a Basis row and a scenario numeric output
  mechanically checkable?
- adjacent contracts: assessment D-* evidence, FINAL evidence map
- evidence seam: `tests/lib/run.test.mjs`, `tests/lib/scenario.test.mjs`
- not in scope: FINAL/panel content; live-run repair; a calculator
- triggered policies: `openspec/policies/evidence-and-claims.md`,
  `openspec/policies/simple-reliable-control.md`

## Approval

- approver: user instruction (2026-10-22 cleaning sweep)
- date: 2026-10-22
- decision: approved
- conditions: Basis/scenario only; do not fold FINAL/panel into this change

## Routing

- level: L2
- owner files: `src/lib/gates/basis.mjs`, `src/lib/gates/scenario.mjs`,
  `workspace/templates/run/{basis/BASIS.md,scenarios/SCENARIOS.md}`
- single home: the gate owns the shape; the template is the run seed
- discovery entry: `bsim check --gate basis|scenario`
- earliest capture layer: gate unit tests and the run fixture
