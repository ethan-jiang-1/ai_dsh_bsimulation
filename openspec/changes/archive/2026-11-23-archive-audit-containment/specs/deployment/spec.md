# Spec Delta — deployment

## ADDED Requirements

### Requirement: The purge audit lands in the run set or the purge fails

`bsim purge` SHALL write its audit row to `<workspace>/runs/.archive/_audit.jsonl`
before deleting the case. A symbolic link or a non-regular file at that path SHALL
be refused by name before any write, nothing SHALL be created outside the run set,
and the archived case and its sidecar SHALL remain.

#### Scenario: A symlinked audit file

- **WHEN** `.archive/_audit.jsonl` is a symbolic link and `bsim purge` runs
- **THEN** the command refuses naming the file, writes nothing outside the run
  set, and keeps the case

#### Scenario: A swap between the check and the write

- **WHEN** the audit leaf becomes a symbolic link after the check
- **THEN** the write is refused without following it, and the case stays

#### Scenario: A non-regular audit file

- **WHEN** a directory occupies the audit path
- **THEN** the command refuses naming the path and keeps the case and sidecar

#### Scenario: A normal purge

- **WHEN** the audit path is absent or a regular file
- **THEN** the row is appended and the case is deleted as before
