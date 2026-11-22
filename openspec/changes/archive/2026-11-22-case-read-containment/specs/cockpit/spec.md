# Spec Delta — cockpit

## ADDED Requirements

### Requirement: Every FINAL consumer gives the same answer

The final gate, the projection, the process document, `/bizsim/final`, and
`bsim publish` SHALL agree on whether a case delivered: FINAL counts only when
`deliverables/FINAL.md` is a regular file inside the case with no symlinked
segment. The route SHALL refuse a symlinked or non-regular FINAL; the gate SHALL
fail naming `G18`; the projection SHALL report `final.exists: false`; the process
summary SHALL report `closedPending`.

#### Scenario: A symlinked FINAL

- **WHEN** `deliverables/FINAL.md` is a symlink to a file outside the case, or
  `deliverables/` is a symlink out of the case
- **THEN** the route refuses, the gate fails naming `G18`, the projection reports
  FINAL absent, and a closed run's process summary reports pending

#### Scenario: An ordinary FINAL

- **WHEN** FINAL is a regular file inside the case
- **THEN** the route serves it, the gate passes, the projection reports it
  present, and a closed run's process summary reports delivered

#### Scenario: A directory at FINAL

- **WHEN** `deliverables/FINAL.md` is a directory
- **THEN** the route refuses and the gate does not pass

#### Scenario: A closed run without FINAL

- **WHEN** FINAL does not exist
- **THEN** the process summary stays `closedPending` and the gate reports it
  missing without a containment rule
