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
