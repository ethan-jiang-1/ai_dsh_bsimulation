# Spec Delta

## ADDED Requirements

### Requirement: The pack gate fails a mismatched agent pack

`bsim check --gate pack` SHALL pass only when the current pack identity matches
the run's recorded `agent_pack`. It SHALL fail with both identities on a
mismatch, report `unpinned` for a v9 run without the field, and be included in
`--gate all`/`--gate full`. The gate SHALL NOT write state.

#### Scenario: Matching identity

- **WHEN** the run's `agent_pack` equals the current pack name, version, and
  digest
- **THEN** `bsim check --gate pack` reports PASS and appends no failure row

#### Scenario: Mismatched identity

- **WHEN** the current pack digest differs from the run's recorded digest
- **THEN** the gate fails naming both digests and `bsim advance` does not proceed

#### Scenario: Legacy identity

- **WHEN** a v9 run has no `agent_pack`
- **THEN** the gate reports `unpinned` with a warning and does not claim a pass

#### Scenario: Maximal audit includes the pack gate

- **WHEN** `bsim check --gate all` runs
- **THEN** the result part list includes `pack`
