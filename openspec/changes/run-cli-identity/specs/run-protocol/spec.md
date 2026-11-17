## MODIFIED Requirements

### Requirement: A case entry and discovery are relocatable

`bin/bsim` SHALL resolve `BSIM_PACK`, then the pack installed in a profile under
`$DSH_HOME` whose version matches the case's `state.json.created_with`, then `bsim` on
`PATH`, and SHALL NOT contain an absolute path to the creating machine or a branch that
depends on a repository checkout layout. A recorded version that no installed pack
matches SHALL refuse with the recorded version and the versions found. A case whose
record names no version SHALL keep the `bizsim`-first profile preference. Entry and
discovery SHALL resolve a workspace as `deployment` specifies; `bsim adopt` SHALL copy a
legacy case into `<workspace>/runs/` and record the source. Any path written into the case
SHALL be relative to the case.

#### Scenario: A moved case

- **WHEN** a case is copied to another directory and `BSIM_PACK` points at a
  compatible pack
- **THEN** `bin/bsim status` runs without editing the wrapper

#### Scenario: The recorded pack

- **WHEN** `DSH_HOME` holds two profile packs of different versions and the case records
  one of them
- **THEN** `bin/bsim --which` names the installed pack whose version matches the record,
  and `bin/bsim status` runs under that pack

#### Scenario: A recorded version is not installed

- **WHEN** the case records a pack version that no installed profile holds
- **THEN** `bin/bsim` exits non-zero and names the recorded version and the versions found

#### Scenario: A missing pack

- **WHEN** no `BSIM_PACK`, installed profile pack, or `bsim` on `PATH` resolves
- **THEN** `bin/bsim` exits non-zero and names the install/`BSIM_PACK` action

#### Scenario: A configured data root is removed

- **WHEN** `BSIM_CASES` is set
- **THEN** `bsim list` fails with a removal message; use `--workspace`

#### Scenario: An adopted case

- **WHEN** `bsim adopt /old/cases/case-x --workspace W` runs
- **THEN** `W/runs/case-x` holds a copy, the source is unchanged, and
  `logs/migration.json` names the source

#### Scenario: No absolute path

- **WHEN** a case is initialized, adopted, and advanced
- **THEN** no file under the case contains the creating machine's absolute path
