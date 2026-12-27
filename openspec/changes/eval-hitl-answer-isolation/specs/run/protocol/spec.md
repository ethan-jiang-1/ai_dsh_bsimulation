## MODIFIED Requirements

### Requirement: Headless HITL answers are run-scoped and fail closed

In headless mode, automated HITL answers SHALL be read from the active run's answer file or from an explicit host-only H0 answer file configured by the host. The host-only path SHALL be absolute, outside the active run, schema-1, operator-supplied, and SHALL be honored only during intake or framed; a missing, malformed, inside-run, or later-phase input SHALL fail closed rather than inventing answers. The default remains the active run's `human/ANSWERS.json`.

#### Scenario: Missing headless answer file fails closed

- **WHEN** a headless HITL request arrives and neither the run's answer file nor a configured host-only H0 answer file is valid
- **THEN** the answerer fails closed without supplying a fabricated human decision

#### Scenario: Host-only answer file is honored only for H0 and never inside the run

- **WHEN** a headless HITL request arrives at intake or framed with a configured absolute host-only schema-1 answer file outside the run
- **THEN** the answerer returns the matching batch, while a later-phase request or an answer path inside the run delegates and fails closed
