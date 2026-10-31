# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: Archive, restore, and purge are explicit lifecycle commands

The case lifecycle SHALL expose explicit archive, restore, and purge commands.
Archive is a reversible move under the case's run set; restore returns it to a
non-existing target; purge removes only an archived case whose run id matches and
is explicitly confirmed. None of the three SHALL read or delete a DSH session log.

#### Scenario: Archive and restore

- **WHEN** `bsim archive <case> --yes` and then `bsim restore <archived>` run
- **THEN** the case moves under `.archive` with a sidecar, `bsim list` hides it,
  and restore returns the sidecar's original basename

#### Scenario: The archive row

- **WHEN** archive or restore succeeds
- **THEN** the case's `logs/checks.md` gains an `archive` or `restore` row

#### Scenario: A live lock

- **WHEN** `bsim archive` runs while `.bsim.lock` exists
- **THEN** it fails and the case stays in place

#### Scenario: Purge confirmation

- **WHEN** purge lacks `--yes` or names a different run id
- **THEN** it fails and the archived case remains
- **AND** a successful purge appends a row to `.archive/_audit.jsonl`

#### Scenario: No session log

- **WHEN** a case is archived or purged
- **THEN** no file under `$DSH_HOME/sessions` is read or removed

### Requirement: The workspace view uses case language

`bsim list`'s human table and `INDEX.md` SHALL label each case directory as
`case` and SHALL show its question, phase, status, and last activity. `bsim
list --json` SHALL keep `run_id` as the technical identifier. Neither view SHALL
select or imply a latest case.

#### Scenario: Two cases

- **WHEN** a run set holds two cases
- **THEN** the human table and `INDEX.md` show both, with neither marked latest
- **AND** the JSON rows still carry `run_id`

#### Scenario: A renamed directory

- **WHEN** a case directory is renamed
- **THEN** the human row shows the directory as `case` and the recorded
  `run_id` as a note, and no state is rewritten

### Requirement: The workspace index is manual and derived

`bsim index` SHALL write only `INDEX.md` in the run set and SHALL NOT write a
case's `state.json`. An `init` or `advance` SHALL NOT refresh a run-set index. A
directory without `state.json`, a dot-directory, or a `_*` directory SHALL NOT
be a case.

#### Scenario: Indexing a workspace

- **WHEN** `bsim index <workspace>` runs
- **THEN** it writes one derived `INDEX.md` under `<workspace>/runs/` and leaves
  every case state unchanged

#### Scenario: A non-case directory

- **WHEN** the run set contains a directory without `state.json`
- **THEN** `bsim list` skips it and the run set has no state file
