# Spec Delta — deployment

## ADDED Requirements

### Requirement: A case target is not a run-set directory

`bsim import`, `bsim migrate-case`, and `bsim restore` SHALL refuse a target that
is a run-set directory — a directory whose basename is `runs`, that carries the
run-set marker, or that contains a child run bundle — before writing or moving
anything. A case leaf such as `<workspace>/runs/case-x` SHALL remain accepted.

#### Scenario: Import into the run-set root

- **WHEN** an archive is imported with `<workspace>/runs` as the target
- **THEN** the command exits non-zero without writing `state.json` at the root

#### Scenario: Migrate or restore the run-set root

- **WHEN** `migrate-case` or `restore --to` names `<workspace>/runs`
- **THEN** it refuses and leaves the source/archive in place

#### Scenario: A case leaf still works

- **WHEN** the target is `<workspace>/runs/case-x`
- **THEN** the command proceeds as before
