## MODIFIED Requirements

### Requirement: Archive, restore, and purge are explicit lifecycle commands

The case lifecycle SHALL expose explicit archive, restore, and purge commands. Archive is
a reversible move under the case's run set; restore returns it to a non-existing target;
purge removes only an archived case whose run id matches and is confirmed. A move and its
audit row SHALL be one action: when the row cannot be appended, the move SHALL be rolled
back (or the failure SHALL name the moved path), so the result matches the tree. No command
SHALL read or delete a DSH session log.

#### Scenario: Archive and restore

- **WHEN** `bsim archive <case> --yes` and then `bsim restore <archived>` run
- **THEN** the case moves under `.archive` with a sidecar, `bsim list` hides it,
  and restore returns the sidecar's original basename

#### Scenario: The archive row

- **WHEN** archive or restore succeeds
- **THEN** the case's `logs/checks.md` gains an `archive` or `restore` row

#### Scenario: An unwritable audit log

- **WHEN** the audit row cannot be appended (for example `logs/checks.md` is a directory)
- **THEN** archive rolls the move back and removes its sidecar, restore rolls the move
  back and keeps its sidecar, and both report the failure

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
