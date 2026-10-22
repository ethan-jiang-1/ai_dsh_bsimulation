## ADDED Requirements

### Requirement: Evidence names the iteration and digest it used

For a v4+ run, `assessment/ASSESSMENT.md` and the active candidate `PLAN.md` SHALL carry `source_iteration` and `source_basis_digest` equal to the current state. A mismatch SHALL fail the assessment or PEV gate and name both values.

#### Scenario: A stale assessment

- **WHEN** ASSESSMENT names an older iteration or digest
- **THEN** the assessment gate fails

#### Scenario: A current assessment

- **WHEN** the assessment headers equal `state.iteration` and `state.basis_digest`
- **THEN** the assessment gate passes

### Requirement: PEV follows the active candidate

For a v4+ run, the PEV gate SHALL inspect `pev/a` and only `candidates/<state.active_candidate>/pev/c`. A non-active candidate lane SHALL be reported as superseded and SHALL NOT block or satisfy the run. At `candidates` with no active candidate the gate SHALL fail.

#### Scenario: An unselected failing lane

- **WHEN** a non-active candidate lane records `fail` and the active lane records `pass`
- **THEN** the PEV gate passes and reports the non-active lane as superseded

#### Scenario: No active candidate

- **WHEN** a `decision_review` is at `candidates` with no `active_candidate`
- **THEN** the PEV gate fails naming the missing selection

### Requirement: PEV binds the digest it verified

For a v4+ run, PEV-A `PLAN.md`/`VALIDATE.md` SHALL name the current `source_iteration` and `source_basis_digest`; PEV-C SHALL name the current `source_iteration` and the `plan_digest` of the active candidate PLAN. A mismatch SHALL fail the PEV gate.

#### Scenario: A stale PEV-A digest

- **WHEN** the newest PEV-A VALIDATE names an old Basis digest
- **THEN** the PEV gate fails

#### Scenario: A changed candidate plan

- **WHEN** the active PLAN changes after its PEV-C verdict
- **THEN** the `plan_digest` mismatch fails the PEV gate

### Requirement: Candidate decisions are finite and name a real candidate

`candidate_selection` SHALL accept only `select`, `build_alternatives`, `revise` at `reviewed`; `candidate_disposition` SHALL accept only `adopt`, `revise`, `alternative`, `reject` at `reviewed`/`validated`. A named candidate SHALL be a `candidates/<id>/` directory; `select` needs one. A `decision_review` disposition SHALL use `active_candidate`; a non-candidate run SHALL record `none`. An unknown option, missing directory, or invalid candidate SHALL fail without a row.

#### Scenario: An unknown option

- **WHEN** `candidate_selection --option maybe` runs
- **THEN** it fails and appends no row

#### Scenario: A missing candidate

- **WHEN** `candidate_selection select --candidate C9` runs and `candidates/C9/` does not exist
- **THEN** it fails and appends no row

#### Scenario: A non-active disposition

- **WHEN** the active candidate is C1 and a decision_review disposition names C2
- **THEN** it fails and appends no row

#### Scenario: A quick review disposition

- **WHEN** a quick_review records `candidate_disposition adopt` with no candidate
- **THEN** the row records `none` and the final gate accepts it
