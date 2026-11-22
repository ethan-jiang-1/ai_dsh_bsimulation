# Spec Delta — deployment

## ADDED Requirements

### Requirement: A command acts on the target it declares

A command SHALL act only on the target the caller names. An argument the command
does not declare SHALL be refused by name instead of being dropped, and a command
whose usage names a required target flag SHALL refuse to run without it. A case a
command creates or restores SHALL live inside a run set (`<workspace>/runs/`).

#### Scenario: An undeclared positional argument

- **WHEN** `bsim clean <path> --yes` runs (the command takes no positional)
- **THEN** it refuses naming the unexpected argument and touches no home

#### Scenario: A deleting command without its target flag

- **WHEN** `bsim clean --yes` runs with no `--home`
- **THEN** it refuses naming `--home` and removes nothing

#### Scenario: A restore target outside a run set

- **WHEN** `bsim restore <archived> --to <dir>` names a directory whose parent is
  not `runs`
- **THEN** it refuses and the archived case stays in place

#### Scenario: A migrate target outside a run set

- **WHEN** `bsim migrate-case <old> <dir>` names a directory whose parent is not
  `runs`
- **THEN** it refuses, creates nothing, and leaves the source intact

#### Scenario: A legal invocation

- **WHEN** a documented invocation names its targets (`clean --home`,
  `index --workspace`, `restore --to <workspace>/runs/case-x`)
- **THEN** the command behaves as before
