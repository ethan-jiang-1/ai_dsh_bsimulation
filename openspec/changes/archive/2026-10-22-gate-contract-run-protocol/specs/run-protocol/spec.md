## ADDED Requirements

### Requirement: H2 disposition is recorded at the review route

`bsim decide --type candidate_disposition` SHALL be accepted only when the run
is at `reviewed` or `validated`, and the decision row SHALL record that phase in
its `node` column. At any other phase it SHALL fail without appending a row. A
`closed` run SHALL reject every new decision and keep its published status. The
final and structure gates SHALL accept only a `candidate_disposition` row whose
recorded node is `reviewed` or `validated`.

#### Scenario: Disposition at intake

- **WHEN** a run at `intake` requests
  `bsim decide --type candidate_disposition`
- **THEN** the command exits non-zero, appends no row, and a FINAL that would
  otherwise pass still fails the final gate

#### Scenario: Disposition at the review route

- **WHEN** a run at `reviewed` or `validated` records a
  `candidate_disposition`
- **THEN** the row's node is that phase and the final gate accepts it

#### Scenario: Decision after publish

- **WHEN** a `closed`, published run requests any `bsim decide`
- **THEN** the command fails and `status` stays `accepted_working_view`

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
