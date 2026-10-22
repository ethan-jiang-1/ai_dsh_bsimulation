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

### Requirement: A failed standalone check is audited

A failing standalone `bsim check <run> --gate <gate>` SHALL append exactly one
FAIL row to `logs/checks.md` naming the requested gate and its errors. A
passing check SHALL append nothing. `bsim check` SHALL NOT modify `state.json`
or `CURRENT.md` under any outcome.

#### Scenario: Failing check appends a row

- **WHEN** `bsim check <run> --gate panel` fails with named errors
- **THEN** `logs/checks.md` gains one `check:panel` FAIL row carrying those
  errors, and `state.json` and `CURRENT.md` are byte-identical

#### Scenario: Passing check stays silent

- **WHEN** `bsim check <run> --gate structure` passes on the same bundle
- **THEN** `logs/checks.md` is unchanged
