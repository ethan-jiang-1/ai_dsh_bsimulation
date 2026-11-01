# Spec Delta — deployment

## RENAMED Requirements

- FROM: `### Requirement: The new-case route writes only under the configured case root`
- TO: `### Requirement: The new-case route writes only under the workspace's run set`

## MODIFIED Requirements

### Requirement: The new-case route writes only under the workspace's run set

`POST /bizsim/cases/new` SHALL require a `workspace` outside the pack, the home,
and every DSH-owned root, and SHALL write only under `<workspace>/runs/`. It
SHALL reject a missing or invalid workspace, an invalid or occupied slug, a bad
BP, or an unsupported run type, claim the target exclusively, and return
`{ casePath, runId }` only after initialization. It SHALL NOT read
`BSIM_CASES`, `--data`, or a recorded `casesRoot`.

#### Scenario: A valid create

- **WHEN** the workspace exists, the slug is free, the question is non-empty, and
  the BP is readable and under the bound
- **THEN** exactly one run is created under `<workspace>/runs/` with
  `state.json`, `RUN_RECORD.md`, `RUN.md`, and `input/BP.md`, and the submitted
  question reaches the protocol initializer

#### Scenario: Concurrent requests use the same slug

- **WHEN** two create requests concurrently reserve the same `case-<slug>` target
- **THEN** exactly one request succeeds and the other fails without deleting or
  changing the successful run

#### Scenario: Initialization fails after reservation

- **WHEN** `bsim init` fails after this request acquired the target reservation
- **THEN** this request removes only its own reservation/staging data and leaves
  no partial run directory

#### Scenario: A taken slug

- **WHEN** `case-<slug>` already exists before the request
- **THEN** the route rejects and does not modify the existing directory

#### Scenario: A missing root

- **WHEN** the request names no workspace, a workspace that does not exist, or
  the legacy `BSIM_CASES`/`casesRoot` value
- **THEN** the route returns a 400 with an actionable message and writes nothing

#### Scenario: Invalid entry payload

- **WHEN** the question is blank, the BP is unreadable/empty/oversized, or the run
  type is unsupported
- **THEN** the route returns an actionable error and writes no run data

### Requirement: Run-set discovery resolves a workspace

`bsim list`, `bsim index`, `bsim doctor`, and `bsim start` SHALL resolve one
workspace in the order explicit `--workspace`, `BSIM_WORKSPACE`, the selected
setup record's `workspace.path`, then the nearest ancestor directory whose
`runs/` qualifies, and SHALL fail with actionable commands when none resolves.
`BSIM_CASES`, `--data`, and a recorded `casesRoot` SHALL fail with a removal
message instead of becoming another resolver. More than one profile record with
no explicit target SHALL fail and name the profiles.

#### Scenario: An explicit workspace

- **WHEN** `bsim list --workspace W` runs and `W/runs` is a run set
- **THEN** it lists the runs under `W/runs`

#### Scenario: An explicit run set

- **WHEN** `bsim list /tmp/cases` or `BSIM_CASES=/tmp/cases bsim list` runs
- **THEN** it exits non-zero and explains that the legacy root was removed and
  `--workspace` is the replacement

#### Scenario: From inside a run

- **WHEN** `bsim list` runs in `<ws>/runs/case-x/basis` with no flag or env
- **THEN** the resolved workspace is `<ws>` and the lists are its runs

#### Scenario: Nothing resolves

- **WHEN** no explicit path, environment value, record, or qualifying ancestor
  exists
- **THEN** the command exits non-zero and prints `--workspace`,
  `BSIM_WORKSPACE`, and `bsim setup --workspace` as the next steps
