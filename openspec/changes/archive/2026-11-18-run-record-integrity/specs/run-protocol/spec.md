## MODIFIED Requirements

### Requirement: The case compass is derived

`CURRENT.md` SHALL be written only by `bsim` and SHALL carry the case question, phase,
plain-language status, next action, one entry skill or none, and the FINAL path. Rewriting
it from the same state and files SHALL be byte-identical. Every field it derives from state
SHALL agree with `state.json`; the structure gate SHALL fail on one that does not.
Machine-only fields (`revision`, `basis_digest`, `session_id`, `updated_at`) SHALL remain
in `state.json`, not the compass.

#### Scenario: A fresh case

- **WHEN** a case is initialized and H0 has not run
- **THEN** the compass shows `(H0 pending)`, the `intake` entry skill, and FINAL as not yet
- **AND** a second rewrite is byte-identical

#### Scenario: A simulated case

- **WHEN** the case reaches `simulated`
- **THEN** the compass names `simulate` and its next action names the `synthesize` hand-off

#### Scenario: A published case

- **WHEN** `bsim publish` sets `accepted_working_view`
- **THEN** the compass shows the accepted status and no entry skill

#### Scenario: A stale derived field

- **WHEN** a hand-edited compass changes its status, language, iteration, schema,
  run_type, or active decision away from state
- **THEN** the structure gate fails naming the field

### Requirement: A run's identity record is write-once

`bsim init` SHALL write `RUN_RECORD.md` once with `run_id`, `run_schema_version`,
`created_with`, `created_at`, `run_type`, and `bp_sha256`. `bsim` SHALL NOT rewrite it.
The structure gate SHALL fail when the record disagrees with `state.json`. A state without
a version SHALL count as legacy only when the run's record does not declare one; a record
that declares a version SHALL fail the gate instead of skipping the contract.

#### Scenario: A new run has a matching record

- **WHEN** `bsim init` creates a run
- **THEN** `RUN_RECORD.md` has the six identity fields and the structure gate passes

#### Scenario: The record disagrees with state

- **WHEN** `RUN_RECORD.md` names a different `run_id` or `bp_sha256`
- **THEN** the structure gate fails and names the field

#### Scenario: A downgraded state

- **WHEN** a v11 run's `state.json` loses `run_schema_version` while its record still
  declares v11
- **THEN** the record and structure gates fail; the run is not read as legacy

### Requirement: A frozen BP copy names its source

`bsim init` SHALL write `input/BP.source.json` next to the frozen copy with `schema: 1`,
`name`, `sha256`, and `captured_at`. `name` SHALL be the basename of the operator's BP
path, `sha256` SHALL equal `state.bp_sha256`, and the note SHALL NOT contain an absolute
path. A case without the note SHALL remain readable and SHALL NOT fail any gate; a present
note that disagrees with state or carries a directory SHALL fail the structure gate.

#### Scenario: A new case records the BP name

- **WHEN** `bsim init` creates a case from an absolute path ending in `acme-bp.md`
- **THEN** `input/BP.source.json` has `schema: 1`, `name: acme-bp.md`, `sha256` equal to
  `state.bp_sha256`, and an ISO `captured_at`

#### Scenario: The note never leaks a machine path

- **WHEN** the operator passes an absolute BP path
- **THEN** the note contains no directory separator and no home prefix

#### Scenario: A tampered note

- **WHEN** a present note's sha256, name, or schema disagrees with state or carries a
  directory component
- **THEN** the structure gate fails naming the note field

#### Scenario: A legacy case without the note

- **WHEN** an existing case has no `input/BP.source.json`
- **THEN** `bsim status` and `bsim check` behave as before
