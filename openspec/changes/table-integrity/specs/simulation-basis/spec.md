## ADDED Requirements

### Requirement: A table declares each id once and both Basis views agree

A frame table (`## Success measures`, `## Fixed constraints`, `## Decision preferences`) and the `## Coverage` table SHALL reject a duplicated id. The `## Basis Items` row and the `basis.json` item for one `B-*` SHALL agree on `role`, `source_ref`, `value_kind`, `materiality`, `use_mode`, `status`, `route_or_revisit`, and `frame_ref`.

#### Scenario: A duplicated frame id

- **WHEN** `frame/GOAL.md` lists `FC-1` twice
- **THEN** the frame gate fails naming the duplicate row

#### Scenario: A drifted Basis field

- **WHEN** the two views declare different `role` values for `B-001`
- **THEN** the basis gate fails naming both values

#### Scenario: A consistent ledger

- **WHEN** ids are unique and both views agree
- **THEN** every gate keeps its previous verdict
