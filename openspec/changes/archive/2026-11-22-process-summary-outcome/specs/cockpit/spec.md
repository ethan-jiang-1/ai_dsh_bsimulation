# Spec Delta — cockpit

## ADDED Requirements

### Requirement: A closed run with FINAL is summarized as delivered

When a run's phase is closed and `deliverables/FINAL.md` is present, the process
summary SHALL be `closedDelivered`, independent of the closed stage's `current`
or blocked state. A later `check:*` failure SHALL remain visible as a separate
exception. A closed run without FINAL SHALL remain `closedPending`.

#### Scenario: A closed run with FINAL and a later failure

- **WHEN** the run is closed, FINAL exists, and a later `check:trace` failed
- **THEN** the closed summary is `closedDelivered` and the exception still names the gate

#### Scenario: A closed run without FINAL

- **WHEN** the run is closed but FINAL does not exist
- **THEN** the closed summary is `closedPending`
