# run-protocol Delta

## ADDED Requirements

### Requirement: The workspace view uses case language

`bsim list`'s human table and `INDEX.md` SHALL label each case directory as `case` and SHALL show its question, phase, status, and last activity. `bsim list --json` SHALL keep `run_id` as the technical identifier. Neither view SHALL select or imply a latest case.

#### Scenario: Two cases

- **WHEN** a workspace holds two cases
- **THEN** the human table and `INDEX.md` show both, with neither marked latest
- **AND** the JSON rows still carry `run_id`

#### Scenario: A renamed directory

- **WHEN** a case directory is renamed
- **THEN** the human row shows the directory as `case` and the recorded `run_id` as a note, and no state is rewritten

### Requirement: The workspace index is manual and derived

`bsim index` SHALL write only `INDEX.md` and SHALL NOT write a case's `state.json`. An `init` or `advance` SHALL NOT refresh a root index. A directory without `state.json`, a dot-directory, or a `_*` directory SHALL NOT be a case.

#### Scenario: Indexing a workspace

- **WHEN** `bsim index <workspace>` runs
- **THEN** it writes one derived `INDEX.md` and leaves every case state unchanged

#### Scenario: A non-case directory

- **WHEN** the workspace contains a directory without `state.json`
- **THEN** `bsim list` skips it and the root has no state file
