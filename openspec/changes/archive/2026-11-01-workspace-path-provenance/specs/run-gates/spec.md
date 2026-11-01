# Spec Delta — run-gates

## MODIFIED Requirements

### Requirement: The trace gate requires a completed turn with provable provenance

`bsim check --gate trace` SHALL require the linked session log to carry an
`agentPreset: lead`, a `session` header whose `cwd` is the project workspace,
and a `working-directory/change` event whose `cwd` is the run directory, plus
the Lead tool face, an assistant message, and a last turn that ended with
`turn/end`. It SHALL NOT require prompt prose or a persona string. A missing or
foreign workspace, a missing or foreign working directory, a cwd-is-run session,
a failed or aborted last turn, or an unreadable log SHALL fail the gate with a
diagnostic.

#### Scenario: Failed last turn

- **WHEN** the log's last terminal event is `turn/failed` or `turn/aborted`
- **THEN** the trace gate fails and names the outcome

#### Scenario: Missing or foreign cwd

- **WHEN** the session header has no `cwd`, its `cwd` is not the project
  workspace, its working directory is not the run, or its `cwd` is the run
  itself (legacy cwd-is-run)
- **THEN** the trace gate fails, names the missing/foreign value, and does not
  accept the session as provenance

#### Scenario: Unreadable log

- **WHEN** the linked log cannot be read
- **THEN** the gate fails with the read error instead of passing
