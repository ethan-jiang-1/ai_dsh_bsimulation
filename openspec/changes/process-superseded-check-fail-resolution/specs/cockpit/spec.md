## ADDED Requirements

### Requirement: Process projection clears superseded check failures after covering advance passes

When `logs/checks.md` records a `check:<gate> FAIL` followed by an `advance:<phase> PASS` whose `phaseGates` set covers `<gate>` (with no newer `check:<gate> FAIL` afterwards), `buildProcessDetail` SHALL preserve `fails` in `gates[]` while no longer marking that phase `blocked` or emitting `{ key: 'gate' }`, and SHALL derive `stage: 'done'` when `phase.id === 'closed'` and `state.status === 'accepted_working_view'` with no unresolved gate failures.

#### Scenario: Published closed run with earlier check:brief FAIL renders done instead of blocked

- **WHEN** a `closed` + `accepted_working_view` run has `check:brief | FAIL` followed by `advance:reviewed | PASS`, `advance:closed | PASS`, and `publish | PASS`
- **THEN** `closed.stage` is `'done'`, `closed.exception` is `null`, `closed.summary.key` is `'closedDelivered'`, and `check:brief` retains `fails: 1`
- **AND** a subsequent `check:brief | FAIL` appended after `advance:closed | PASS` still yields `closed.stage === 'blocked'` and `closed.exception.key === 'gate'`
