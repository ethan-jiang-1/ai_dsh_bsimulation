## MODIFIED Requirements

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
