# Spec Delta

## ADDED Requirements

### Requirement: A run records and enforces its agent pack

A v10 run SHALL record `agent_pack {name, version, digest}` in `state.json` and
`RUN_RECORD.md`. `bsim status` SHALL report a mismatch; `bsim check --gate pack`
and every state-writing command SHALL fail closed on a mismatch. A v9 run
without the field SHALL be reported as unpinned, not passed as compatible.

#### Scenario: The same pack

- **WHEN** a v10 case runs with the pack name, version, and digest it recorded
- **THEN** `bsim status` and `bsim check --gate pack` pass

#### Scenario: A different pack

- **WHEN** the current pack has a different version or digest
- **THEN** `bsim status` names both identities, `bsim check --gate pack` fails,
  and `bsim advance` refuses without changing state

#### Scenario: A legacy run

- **WHEN** a v9 case has no `agent_pack`
- **THEN** the pack gate reports `unpinned` and a write command warns but does
  not claim the pack was verified

### Requirement: A case entry and discovery are relocatable

`bin/bsim` SHALL resolve `BSIM_PACK`, then `bsim` on `PATH`, then the repository
fallback, and SHALL NOT contain an absolute path to the creating machine. `bsim
list` and `bsim index` SHALL resolve an explicit root, then `BSIM_CASES`, then
`./runs`. Any path written into the case SHALL be relative to the case.

#### Scenario: A moved case

- **WHEN** a case is copied to another directory and `BSIM_PACK` points at a
  compatible pack
- **THEN** `bin/bsim status` runs without editing the wrapper

#### Scenario: A missing pack

- **WHEN** no `BSIM_PACK`, `bsim` on `PATH`, or repository fallback resolves
- **THEN** `bin/bsim` exits non-zero and names the install/`BSIM_PACK` action

#### Scenario: A configured data root

- **WHEN** `BSIM_CASES` names a directory with two cases and no positional root
  is given
- **THEN** `bsim list` reports those two cases

#### Scenario: No absolute path

- **WHEN** a case is initialized and advanced
- **THEN** no file under the case contains the creating machine's absolute path

### Requirement: A closed run is unpublished until publish

`bsim advance --to closed` SHALL set `status: closed_unpublished`. Only
`bsim publish` SHALL set `accepted_working_view`, and it SHALL require the
run to be `closed_unpublished`. A second publish SHALL fail without changing
state. The compass and status label SHALL distinguish the two states.

#### Scenario: Advance to closed

- **WHEN** a run that passes the final and review gates advances to `closed`
- **THEN** `status` is `closed_unpublished` and the compass offers `deliver`

#### Scenario: Publish after present

- **WHEN** a closed-unpublished run's session log contains the FINAL present
  event
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: Publish twice

- **WHEN** an `accepted_working_view` run requests `bsim publish` again
- **THEN** the command fails, names the already-published status, and writes no
  new state

#### Scenario: A v9 closed run

- **WHEN** a v9 run is already `closed` with `accepted_working_view`
- **THEN** it remains readable and is not rewritten by this contract
