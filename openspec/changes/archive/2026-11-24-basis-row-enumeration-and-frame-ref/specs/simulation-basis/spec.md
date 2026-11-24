## ADDED Requirements

### Requirement: Basis rows declare a closed role, materiality, and use_mode

Every Basis row — the `## Basis Items` table row and the `basis.json` item — SHALL carry `role`, `materiality`, and `use_mode` from their declared enums. An out-of-enum value SHALL fail the basis gate naming the field and the value; it SHALL NOT be treated as a legal value that simply matches no rule.

#### Scenario: A spelling variant of a rule-triggering value

- **WHEN** a row writes `materiality: Decision_Critical` with `status: missing` and `route_or_revisit: none`
- **THEN** the basis gate fails naming `unknown materiality "Decision_Critical"` instead of passing because the routing rule saw no exact match

#### Scenario: A legal enum value

- **WHEN** a row carries `role: market_fact`, `materiality: supporting`, and `use_mode: sensitivity`
- **THEN** the basis gate keeps its previous verdict

### Requirement: frame_ref belongs to the frame roles

In a v3+ run, a non-empty `frame_ref` SHALL appear only on a row whose `role` is `constraint` or `decision_preference`. A row with any other role and a non-empty `frame_ref` SHALL fail the basis gate, whatever the reference resolves to; a legacy run keeps the pre-frame rule set.

#### Scenario: A resolvable reference on a non-frame role

- **WHEN** a `role: bp_number` row carries `frame_ref: FC-1` and `FC-1` exists in `frame/GOAL.md`
- **THEN** the basis gate fails naming the role and the surplus reference

#### Scenario: A frame role still binds

- **WHEN** a `role: constraint` row carries a resolvable `FC-1`
- **THEN** the basis gate keeps its previous verdict
