# Spec Delta

## ADDED Requirements

### Requirement: Setup defaults the case root outside the DSH home

`bsim setup` SHALL resolve the case root in the order explicit `--data`,
`BSIM_CASES`, then `<home>/../BizSim/cases`. The default SHALL be outside
`$DSH_HOME` and outside the pack root. An existing setup record's recorded
`casesRoot` SHALL win on a rerun unless `--data` or `BSIM_CASES` is given.

#### Scenario: A default setup

- **WHEN** `bsim setup --home /tmp/home --profile bizsim` runs without `--data`
  and without `BSIM_CASES`
- **THEN** `setup.json#casesRoot` is `<home>/../BizSim/cases`, not
  `<home>/cases`, and the directory exists

#### Scenario: An environment root

- **WHEN** `BSIM_CASES=/tmp/cases` and no `--data` is given
- **THEN** setup records `/tmp/cases` as the case root

#### Scenario: An existing record

- **WHEN** a setup record already names `<home>/cases` and setup runs again
  without `--data` or `BSIM_CASES`
- **THEN** the recorded root is kept and no case is moved

### Requirement: Doctor exposes the deployment data inventory

`bsim doctor --data` SHALL print one row per deployment fact (home, profile,
setup record, cases root, workspace documents, sessions, installed pack, and
profile patch) with its path, existence, file mode when it exists, owner, and
delete instruction. It SHALL NOT write. `--json` SHALL carry the same rows
under `data`. `doctor` SHALL warn when the case root is inside `$DSH_HOME`.

#### Scenario: A clean deployment

- **WHEN** setup completed and `bsim doctor --data` runs
- **THEN** every row names a path and an owner, and the exit code is zero

#### Scenario: A case root inside the home

- **WHEN** `setup.json#casesRoot` is `<home>/cases`
- **THEN** doctor prints `WARN cases-root-in-home` and names the deletion risk

#### Scenario: A missing record

- **WHEN** the home has no setup record
- **THEN** `doctor --data` reports the record as absent without failing the
  whole deployment check

### Requirement: Clean removes only deployment metadata

`bsim clean --home <dir> [--profile <name>] --yes` SHALL delete the deployment
record under `$DSH_HOME/bizsim` and the empty `bizsim` directory. It SHALL NOT
delete a case, a session, a profile, a workspace document, or the installed
pack. Without `--yes` it SHALL fail before writing. It SHALL refuse the global
home unless `--allow-global` is passed and SHALL refuse a path outside the
resolved home.

#### Scenario: A clean run

- **WHEN** a case and a session exist and `clean --home <home> --yes` runs
- **THEN** the setup record is gone and the case and session are unchanged

#### Scenario: No confirmation

- **WHEN** `clean --home <home>` runs without `--yes`
- **THEN** it exits non-zero and removes nothing

#### Scenario: A path outside the home

- **WHEN** `--home` resolves outside the requested record root
- **THEN** the command refuses and names the resolved home
