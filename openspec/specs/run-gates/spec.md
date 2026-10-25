# run-gates Specification

## Purpose
Own the gate contract: which gates a phase advance enforces, how a failed check is recorded, and what evidence a publish requires. Moving these out of `run-protocol` leaves that capability with phases, state, and the single writer.

## Requirements

### Requirement: PEV gate requires a passing verdict

`bsim check --gate pev` SHALL fail unless every lane it inspects has an
iteration whose `VALIDATE.md` records `validation_verdict: pass`. The newest
iteration SHALL be selected by its numeric suffix, not by lexicographic order. A
`decision_review` run at `candidates` SHALL also have a candidate PEV-C lane;
PEV-A alone SHALL NOT satisfy the gate. A failure SHALL name the lane and the
iteration it judged.

#### Scenario: Failed PEV validation

- **WHEN** the newest iteration of a PEV lane records `validation_verdict: fail`
- **THEN** `bsim check --gate pev` fails and `bsim advance` does not proceed

#### Scenario: A later failing iteration

- **WHEN** `iter-2` records `pass` and `iter-10` records `fail`
- **THEN** the gate fails on `iter-10`

#### Scenario: Candidate lane missing

- **WHEN** a `decision_review` at `candidates` has a PEV-A lane but no candidate
  PEV-C iteration
- **THEN** the PEV gate fails naming the missing candidate lane

### Requirement: Advance enforces the phase acceptance gates

`bsim advance` SHALL evaluate every gate assigned to the target phase and SHALL
refuse the transition when any gate fails, leaving `state.json` unchanged. A run
that satisfies every assigned gate SHALL complete the transition.
`stress_test` and `decision_review` SHALL require the panel and PEV-A gates
before `reviewed` and again before `closed`; `quick_review` SHALL NOT. Every run
SHALL require structure, assessment, and scenario before `reviewed`, and
structure and final before `closed`.

#### Scenario: Stress test without panel or PEV

- **WHEN** a `stress_test` at `simulated` with a valid scenario model requests
  `reviewed` with no panel verdicts and no PEV iteration
- **THEN** `bsim advance` fails naming `panel` and `pev`, and `state.json` keeps
  phase `simulated`

#### Scenario: Quick review without panel

- **WHEN** a `quick_review` at `simulated` with a valid scenario model requests
  `reviewed` with no panel or PEV artifacts
- **THEN** the advance succeeds and the phase is `reviewed`

#### Scenario: Compliant run reaches closed

- **WHEN** a run at `validated` holds `deliverables/FINAL.md` with every required
  section, a recorded `candidate_disposition` decision, and the panel and PEV
  lanes its run type requires
- **THEN** advancing to `closed` succeeds and the phase is `closed`

#### Scenario: Closing without FINAL

- **WHEN** a run at `reviewed` requests `closed` without `deliverables/FINAL.md`
- **THEN** the advance fails and the phase is unchanged

#### Scenario: PEV-A regressed before close

- **WHEN** a `stress_test` at `reviewed` has a newest PEV-A verdict that is not
  `pass`
- **THEN** advancing to `closed` fails naming `pev` and the phase stays
  `reviewed`

#### Scenario: Blank scenario model

- **WHEN** a run at `simulated` requests `reviewed` with a blank or incomplete
  `scenarios/SCENARIOS.md`
- **THEN** the advance fails naming `scenario` and the phase stays `simulated`

### Requirement: bsim check evaluates one named gate

`bsim check` SHALL require an explicit `--gate`; without one it SHALL exit
non-zero and name the accepted gates. `--gate all` SHALL evaluate every gate, and
`full` SHALL be accepted as an alias with the same meaning. A gate set SHALL
print `PASS` only when every gate in it passed.

#### Scenario: Missing gate flag

- **WHEN** `bsim check <run>` runs without `--gate`
- **THEN** it exits non-zero, names the accepted gates, and reports no PASS

#### Scenario: All gates on a blank run

- **WHEN** `bsim check <run> --gate all` runs on a freshly initialized bundle
- **THEN** it reports FAIL and names the failing gates
