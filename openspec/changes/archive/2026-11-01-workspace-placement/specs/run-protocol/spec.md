# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: A case entry and discovery are relocatable

`bin/bsim` SHALL resolve `BSIM_PACK`, then `bsim` on `PATH`, then the repository
fallback, and SHALL NOT contain an absolute path to the creating machine. Entry
and discovery SHALL resolve a workspace as `deployment` specifies; `bsim adopt`
SHALL copy a legacy case into `<workspace>/runs/` and record the source. Any path
written into the case SHALL be relative to the case.

#### Scenario: A moved case

- **WHEN** a case is copied to another directory and `BSIM_PACK` points at a
  compatible pack
- **THEN** `bin/bsim status` runs without editing the wrapper

#### Scenario: A missing pack

- **WHEN** no `BSIM_PACK`, `bsim` on `PATH`, or repository fallback resolves
- **THEN** `bin/bsim` exits non-zero and names the install/`BSIM_PACK` action

#### Scenario: A configured data root

- **WHEN** `BSIM_CASES` names a legacy run set and no workspace is given
- **THEN** `bsim list` reports its runs

#### Scenario: An adopted case

- **WHEN** `bsim adopt /old/cases/case-x --workspace W` runs
- **THEN** `W/runs/case-x` holds a copy, the source is unchanged, and
  `logs/migration.json` names the source

#### Scenario: No absolute path

- **WHEN** a case is initialized, adopted, and advanced
- **THEN** no file under the case contains the creating machine's absolute path
