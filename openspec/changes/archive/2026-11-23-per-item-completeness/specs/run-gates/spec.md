# Spec Delta — run-gates

## ADDED Requirements

### Requirement: The drift warning covers every shipped reference file

The run-manual drift check SHALL compare every reference file the pack ships under
`scaffold/templates/run/reference/`, deriving the set from the pack rather than a
hand-written list. A stale or missing shipped file SHALL be named; a run that
predates the reference directory SHALL still be skipped.

#### Scenario: A stale shipped reference file

- **WHEN** any file the pack ships under `reference/` is edited in a run
- **THEN** the drift warning names that file

#### Scenario: A new shipped reference file

- **WHEN** the pack adds a file to `reference/`
- **THEN** the check compares it without a code change
