# Spec Delta

## MODIFIED Requirements

### Requirement: state.json has exactly one writer

`runs/<slug>/state.json` SHALL be written only by `bsim`. Writers SHALL
serialize on a per-case lock; a writer that cannot acquire it within the bounded
wait SHALL fail without changing state, and `revision` SHALL advance by exactly
one per accepted write. Agents SHALL NOT edit it directly, and `CURRENT.md`
SHALL be derived from it.

#### Scenario: Agent edits state

- **WHEN** an agent changes `state.json` without `bsim`
- **THEN** the next `bsim check` or `bsim advance` reports a mismatch and does not proceed

#### Scenario: A held lock fails the second writer closed

- **WHEN** one process holds the case lock past the wait window and a second
  `bsim advance` starts
- **THEN** the second command fails naming the lock and `state.json` is unchanged

#### Scenario: A waiting writer proceeds after release

- **WHEN** the holder releases within the wait window
- **THEN** the waiting writer completes and `revision` advances by exactly one
