# Proposal: 2026-10-22-positive-acceptance-scenarios

## Why

The spec suite is a red-detector: of 32 `THEN` lines, about 24 describe a
rejection and only a handful describe a completed path. A system that refused
everything could satisfy most of the contract. The terminal deadlock (BUG-001)
survived exactly because no requirement said "a complete run closes".

`run-protocol` gained the close path in `acceptance-satisfiable`. Four other
capabilities still have no success scenario, even though each already has a test
that proves the good path.

## What Changes

- `simulation-basis`: a filled Basis row set passes the Basis gate.
- `scenario-model`: a filled driver tree and scenario matrix pass the Scenario gate.
- `expert-panel`: three structured verdicts plus rubric, brief, and chair
  synthesis pass the Panel gate.
- `decision-brief`: a complete FINAL with an H2 row passes the Final gate.
- 明确不做：no code change, no new gate, no change to any failure scenario.

## Capabilities

### New Capabilities

### Modified Capabilities

- `simulation-basis`: adds one success scenario to "Basis rows declare role, use, and readiness".
- `scenario-model`: adds one success scenario to "Scenarios include a base and an alternative".
- `expert-panel`: adds one success scenario to "Verdicts are independent and structured".
- `decision-brief`: adds one success scenario to "FINAL is the sole terminal deliverable".

## Impact

- Owner files: `openspec/specs/*` only. Each new scenario maps to an existing
  keyless test; no runtime behavior changes.
- Compatibility: failure scenarios are copied unchanged, so nothing is weakened.
- Acceptance: `pnpm test` and `pnpm openspec:check` stay green; the new
  scenarios are proven by `tests/lib/{run,scenario,artifact-gates}.test.mjs`.

## Decomposition

- source_issue: `2026-10-22-acceptance-positive-coverage`
- change_count: 1
- why_this_many: one acceptance seam — four capabilities gain their missing
  success path in one reviewed contract; splitting by capability would create
  four changes that each repeat the same argument.
- not_split_because: no code lands, and the scenarios only mean something as a
  set ("the suite is no longer negative-only").
- landing_order: 1/1

## Change Focus

- primary owner: `openspec/specs/`
- seam: protocol
- bounded question: can a correct artifact be described as accepted, not only as
  rejected?
- adjacent contracts: `run-protocol` (already has the close path)
- evidence seam: the tests named in the design table
- not in scope: new gates, semantic quality of a Basis or a FINAL
- triggered policies: evidence-and-claims, simple-reliable-control

## Approval

- approver: operator
- date: 2026-10-22
- decision: approved
- conditions: every new scenario names an existing passing test; no failure
  scenario may be dropped.

## Routing

- level: L2
- owner files: `openspec/specs/{simulation-basis,scenario-model,expert-panel,decision-brief}`
- single home: the capability spec
- discovery entry: `docs/00-index.md` → `openspec/specs/`
- earliest capture layer: `openspec validate --strict` refusing a MODIFIED block
  that drops a scenario
