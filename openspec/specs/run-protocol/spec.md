# run-protocol Specification

## Purpose

Define the phase protocol, the single state writer, and the BP/Basis freeze.

## Requirements

### Requirement: Phases advance only through bsim

A run SHALL advance only along the declared phase graph, and only through
`bsim advance`. Illegal transitions SHALL fail without changing state.

#### Scenario: Skip a phase

- **WHEN** a run at `intake` requests `simulated`
- **THEN** the command fails and `state.json` is unchanged

### Requirement: state.json has exactly one writer

`runs/<slug>/state.json` SHALL be written only by `bsim`. Agents SHALL NOT edit
it directly, and `CURRENT.md` SHALL be derived from it.

#### Scenario: Agent edits state

- **WHEN** an agent changes `state.json` without `bsim`
- **THEN** the next `bsim check` or `bsim advance` reports a mismatch and does not proceed

### Requirement: BP and Basis are frozen

The BP digest SHALL be frozen at `framed`. The Basis digest SHALL be frozen
before `simulated`. Later material changes require a new run or a governed rerun.

#### Scenario: BP copy changes

- **WHEN** `input/BP.md` no longer matches `bp_sha256`
- **THEN** the structure gate fails

### Requirement: PEV gate requires a passing verdict

The PEV gate SHALL fail unless the newest iteration's `VALIDATE.md` contains
`validation_verdict: pass`. A missing or non-pass value SHALL NOT advance the
run.

#### Scenario: Failed PEV validation

- **WHEN** the newest `VALIDATE.md` contains `validation_verdict: fail`
- **THEN** `bsim check --gate pev` fails and `bsim advance` does not proceed

### Requirement: Headless HITL answers are run-scoped and fail closed

The headless answerer SHALL answer `ask_user_question` only during H0
(`intake`/`framed`) from a run-scoped `human/ANSWERS.json` with `schema: 1` and
`operatorSupplied: true`. Missing, malformed, or incomplete answers SHALL remain
unanswered; H1/H2 SHALL stay human-owned.

#### Scenario: Prepared operator answers

- **WHEN** a root agent asks and `human/ANSWERS.json` names every question id
- **THEN** the answerer returns the selected answers and the run records them as
  operator-supplied

#### Scenario: Missing answer

- **WHEN** the answer file is absent or incomplete
- **THEN** the answerer delegates to the next answerer and fabricates no answer

#### Scenario: H1 question

- **WHEN** the run is at `reviewed` and an answer file exists
- **THEN** the answerer delegates; H1 is not machine-answered

### Requirement: Advance enforces the phase acceptance gates

`bsim advance` SHALL evaluate every gate assigned to the target phase and SHALL
refuse the transition when any gate fails, leaving `state.json` unchanged.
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

### Requirement: Decisions carry provenance

`bsim decide` SHALL record who supplied the decision: `user` for a human
checkpoint and `operator` for a prepared operator answer. It SHALL NOT label an
operator-supplied decision as a human decision, SHALL default to `human`, and
SHALL reject an unknown owner without writing a row.

#### Scenario: Operator-supplied decision

- **WHEN** `bsim decide --owner operator` runs
- **THEN** the row records owner `operator` and the run is not presented as
  human-reviewed

#### Scenario: Unknown owner

- **WHEN** `bsim decide --owner robot` runs
- **THEN** it exits non-zero and appends no row

### Requirement: Publishing requires a present record

`bsim publish` SHALL set `accepted_working_view` only when
`deliverables/FINAL.md` exists and the linked DSH session log contains a
`deliverables/presented` event whose `files[].path` resolves to that file. A
missing session link, unset `DSH_HOME`, missing log, or absent present record
SHALL fail without changing status.

#### Scenario: Present recorded for FINAL

- **WHEN** a closed run has FINAL and its session log contains a
  `deliverables/presented` event naming that file
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: No present record

- **WHEN** the closed run’s log has no present event for FINAL
- **THEN** publish fails naming the missing record, status is unchanged, and a
  FAIL row is appended

#### Scenario: Present names another file

- **WHEN** the only present event names a different path
- **THEN** publish fails; type alone does not satisfy the contract

#### Scenario: Unset DSH_HOME

- **WHEN** `DSH_HOME` is unset at publish time
- **THEN** publish fails with an actionable message and status is unchanged
