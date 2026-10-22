## ADDED Requirements

### Requirement: Advance enforces the phase acceptance gates

`bsim advance` SHALL evaluate every gate assigned to the target phase and SHALL
refuse the transition when any gate fails, leaving `state.json` unchanged.
`stress_test` and `decision_review` SHALL require the panel and PEV-A gates
before `reviewed` and again before `closed`; `quick_review` SHALL NOT. Every run
SHALL require structure and assessment before `reviewed`, and structure and
final before `closed`.

#### Scenario: Stress test without panel or PEV

- **WHEN** a `stress_test` at `simulated` requests `reviewed` with no panel
  verdicts and no PEV iteration
- **THEN** `bsim advance` fails naming `panel` and `pev`, and `state.json` keeps
  phase `simulated`

#### Scenario: Quick review without panel

- **WHEN** a `quick_review` at `simulated` requests `reviewed` with no panel or
  PEV artifacts
- **THEN** the advance succeeds and the phase is `reviewed`

#### Scenario: Closing without FINAL

- **WHEN** a run at `reviewed` requests `closed` without `deliverables/FINAL.md`
- **THEN** the advance fails and the phase is unchanged

#### Scenario: PEV-A regressed before close

- **WHEN** a `stress_test` at `reviewed` has a newest PEV-A verdict that is not
  `pass`
- **THEN** advancing to `closed` fails naming `pev` and the phase stays
  `reviewed`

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
