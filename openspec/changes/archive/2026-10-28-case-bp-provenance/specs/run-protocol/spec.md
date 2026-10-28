# Spec Delta

## ADDED Requirements

### Requirement: A frozen BP copy names its source

`bsim init` SHALL write `input/BP.source.json` next to the frozen copy with
`schema: 1`, `name`, `sha256`, and `captured_at`. `name` SHALL be the basename
of the operator's BP path, `sha256` SHALL equal `state.bp_sha256`, and the note
SHALL NOT contain an absolute path. A case without the note SHALL remain
readable and SHALL NOT fail any gate.

#### Scenario: A new case records the BP name

- **WHEN** `bsim init` creates a case from an absolute path ending in
  `acme-bp.md`
- **THEN** `input/BP.source.json` has `schema: 1`, `name: acme-bp.md`,
  `sha256` equal to `state.bp_sha256`, and an ISO `captured_at`

#### Scenario: The note never leaks a machine path

- **WHEN** the operator passes an absolute BP path
- **THEN** the note contains no directory separator and no home prefix

#### Scenario: A legacy case without the note

- **WHEN** an existing case has no `input/BP.source.json`
- **THEN** `bsim status` and `bsim check` behave as before
