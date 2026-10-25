# Spec Delta

## ADDED Requirements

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

### Requirement: The trace gate requires a completed turn with provable provenance

`bsim check --gate trace` SHALL require the linked session log to carry an
`agentPreset: lead` header whose `session.cwd` resolves to the run directory,
the BizSim Lead persona, the Lead tool face, an assistant message, and a last
turn that ended with `turn/end`. A missing `cwd`, a different run's `cwd`, a
failed or aborted last turn, or an unreadable log SHALL fail the gate.

#### Scenario: Failed last turn

- **WHEN** the log's last terminal event is `turn/failed` or `turn/aborted`
- **THEN** the trace gate fails and names the outcome

#### Scenario: Missing or foreign cwd

- **WHEN** the session header has no `cwd`, or its `cwd` is another run
- **THEN** the trace gate fails and does not accept the session as provenance

#### Scenario: Unreadable log

- **WHEN** the linked log cannot be read
- **THEN** the gate fails with the read error instead of passing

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

