## ADDED Requirements

### Requirement: A decision id is issued once and never reused

`decisions/DECISIONS.md` SHALL NOT repeat a `DEC-*` id; a repeat is a malformed ledger. The next id SHALL be one greater than the highest id ever issued in the run, not merely the highest row currently present.

#### Scenario: A repeated id

- **WHEN** the ledger carries two `DEC-001` rows
- **THEN** reading the ledger fails naming the repeated id

#### Scenario: The newest row deleted

- **WHEN** the newest row is removed and a new decision is recorded
- **THEN** the new row gets the next number, not the deleted one
