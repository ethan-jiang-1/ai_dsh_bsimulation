## ADDED Requirements

### Requirement: A block is a human-routed control state

`bsim block` SHALL append a `human_decision`/`pending` feedback row and a journal entry without changing `status`. A human `block_disposition` (`block|resume|supersede`) SHALL set `blocked`, clear it, or set a terminal `superseded`. While blocked, `advance` and every other decision type SHALL fail; only `block_disposition` SHALL be accepted. A superseded run SHALL refuse advance, decisions, and publish.

#### Scenario: A block request

- **WHEN** an agent runs `bsim block --reason ...`
- **THEN** a human-decision feedback row exists and the status is unchanged

#### Scenario: A blocked run advances

- **WHEN** a run is `blocked` and `advance` runs
- **THEN** it fails and names the clearing decision

#### Scenario: Supersede

- **WHEN** a human records `block_disposition supersede`
- **THEN** the run is terminal and accepts no further commands

### Requirement: A rerun is a material iteration

For a v4+ run at `simulated|reviewed|validated`, `bsim rerun` SHALL move `assessment/`, `candidates/`, `pev/`, `panel/`, `work/`, `scenarios/`, and `deliverables/` to `history/iter-<old>/`, restore the templates, increment `iteration`, return to `basis`, and clear `basis_digest`, `active_candidate`, and `active_decision`. It SHALL keep `input/`, `basis/`, and the record, and SHALL NOT write a second state store.

#### Scenario: A rerun after simulation

- **WHEN** a v4+ run at `simulated` reruns
- **THEN** the phase is `basis`, the iteration is incremented, and the old evidence is under `history/iter-<old>/`

#### Scenario: A legacy run reruns

- **WHEN** a run without `run_schema_version` requests a rerun
- **THEN** it fails and points to a new run

### Requirement: Feedback carries a finite route

`FEEDBACK.md` rows SHALL carry a `route` in `polish|rerun|new_run|new_project|human_decision`. An unknown route SHALL fail without a row. A block request SHALL use `human_decision`.

#### Scenario: An unknown route

- **WHEN** `bsim feedback --route banana` runs
- **THEN** it fails and appends no row

#### Scenario: A rerun route

- **WHEN** a feedback row names `rerun`
- **THEN** the route is recorded for the human/Lead to act on
