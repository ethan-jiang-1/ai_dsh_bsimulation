# Proposal: run-gates-1

## Why

`run-protocol` still carries 37 requirements, including every gate. Which gates a
phase advance enforces, how a failed check is recorded, and what a publish must
prove are one contract today inside a capability that also owns phases and state.
The gate contract has no owner, so a reader cannot find it and the process tab
cites it generically.

## What Changes

- Create the `run-gates` capability with a Purpose and the first three gate
  requirements: `PEV gate requires a passing verdict`, `Advance enforces the phase acceptance gates`, `bsim check evaluates one named gate`.
- Remove those three from `run-protocol` (original text and scenarios unchanged)
  with a Reason and a Migration pointer.
- Add the `run-gates` row to the Step 2 capability table and move the three
  `docs/spec-trace.md` rows to the new capability.
- 明确不做：no behavior change, no CLI change, no `legacy-runs` move, no HITL or
  state requirement moved, no test change.

## Capabilities

### New Capabilities

- `run-gates`: gate applicability per phase, failure accounting, and publish
  evidence.

### Modified Capabilities

- `run-protocol`: three gate requirements move to `run-gates`.

## Impact

- Owner files: `openspec/specs/run-gates/spec.md` (new),
  `openspec/specs/run-protocol/spec.md` (three removals),
  `_backlog/methods/issues-to-openspec.md` (one capability row),
  `docs/spec-trace.md` (three rows).
- Compatibility: behavior is unchanged; every CLI, gate, and test stays as it is.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; the three
  requirements exist only under `run-gates`.

## Decomposition

- source_issue: `run-gates`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: eight requirements move, and each move costs one REMOVED plus one
  ADDED block; the D54 envelope caps a change at six blocks.
- not_split_because: the batches belong to one capability contract; this one
  stamps the capability and moves the first three gates.
- landing_order: 1 of 3; after `cockpit-process`.

## Change Focus

- primary owner: `run-gates`
- seam: gate
- bounded question: does a gate contract have one owner without changing any gate
  behavior? yes: move the text verbatim and keep the tests.
- adjacent contracts: `run-protocol` (phases/state stay), `legacy-runs` (not
  touched), `decision-brief` (publish evidence stays a gate rule)
- evidence seam: the existing gate tests and `docs/spec-trace.md`
- not in scope: behavior, CLI, HITL, state, legacy
- triggered policies: none: no protected surface touched

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-gates/spec.md`
- discovery entry: the Step 2 capability table and the spec trace
- earliest capture layer: `docs/spec-trace.md` plus the existing gate tests
