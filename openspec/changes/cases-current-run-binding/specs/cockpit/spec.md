## ADDED Requirements

### Requirement: Cases marks the effectively bound run

The Cases payload SHALL always carry `currentRun` as a string or `null`, and the Cases home SHALL mark as current exactly one run: the run the host reports. When the host answers `currentRun: null` it SHALL mark no card current. When the projection carries no `currentRun` (a legacy projection) it SHALL fall back to the run the session owns or the working directory, and mark at most one card.

#### Scenario: A viewer session bound elsewhere

- **WHEN** the host answers `currentRun: /ws/runs/case-b` while the session has an older `case-a`
- **THEN** only `case-b` is marked current

#### Scenario: An unbound project

- **WHEN** the host answers `currentRun: null`
- **THEN** no card is marked current

#### Scenario: A legacy projection

- **WHEN** the payload carries no `currentRun` at all
- **THEN** the session's own run is marked current as before
