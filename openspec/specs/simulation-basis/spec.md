# simulation-basis Specification

## Purpose

Define the declared-use ledger that makes a simulation's inputs and limits
auditable.

## Requirements

### Requirement: Every run owns one Basis ledger

Every run SHALL contain `basis/BASIS.md` and `basis/basis.json` with a
`## Basis Items` table and at least one `B-*` row. A Basis SHALL NOT be absent.

#### Scenario: New run is initialized

- **WHEN** `bsim init` creates a run
- **THEN** the Basis templates are present and the Basis gate can run

### Requirement: Basis rows declare role, use, and readiness

Every `B-*` row SHALL appear in both `basis/BASIS.md` and `basis/basis.json`
with the same id. The Markdown row and the JSON item SHALL fill role, source_ref,
value_kind, materiality, use_mode, status, and route_or_revisit. `status` SHALL
be `usable`, `conditional`, `missing`, `conflicting`, `stale`, or `excluded`. A
decision-critical `missing` or `conflicting` row SHALL route `human_now` or
`hard_stop`. A conflict register may use another human table, but its rows SHALL
be full JSON items.

#### Scenario: A filled Basis passes

- **WHEN** every `B-*` row has non-empty role, source_ref, value_kind,
  materiality, use_mode, status, and route in both views
- **THEN** `bsim check --gate basis` passes and the run may advance to
  `simulated`

#### Scenario: Decision-critical gap

- **WHEN** a `decision_critical` row is `missing`
- **THEN** its route is `human_now` or `hard_stop` and the assessment discloses it

#### Scenario: A blank field fails

- **WHEN** a Markdown row or JSON item leaves role, status, use_mode, or route
  empty
- **THEN** the basis gate fails naming the row and field

#### Scenario: A decision-critical gap is not routed

- **WHEN** a decision-critical row is `missing` or `conflicting` and its route
  does not start with `human_now` or `hard_stop`
- **THEN** the basis gate fails naming the row

#### Scenario: A conflict register stays machine-complete

- **WHEN** the human Markdown puts conflicting rows in a separate table
- **THEN** every such `B-*` id is still present in `basis.json` with the required
  fields, and the gate passes
