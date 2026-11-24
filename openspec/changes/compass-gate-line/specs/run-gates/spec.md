## ADDED Requirements

### Requirement: The compass Gate line is derived from the gate owner

The compass's `- Gate:` line SHALL name exactly the gates `phaseGates(run_type, target)` returns for the run's next target; the navigation layer SHALL NOT keep a second gate list.

#### Scenario: A long run at simulated

- **WHEN** a `stress_test` run is at `simulated`
- **THEN** the compass Gate line names `brief` among the gates, as `phaseGates` does
