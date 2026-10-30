## REMOVED Requirements

### Requirement: A case at the current schema requires the decision brief

## ADDED Requirements

### Requirement: A current-schema case requires the decision brief

A case at the current schema SHALL require `assessment/DECISION.json` at the same phase set as ASSESSMENT (`simulated` and later), and the final gate SHALL require `## Decision brief`. New runs SHALL use the current `run_schema_version` (v10).

#### Scenario: A current-schema simulated case

- **WHEN** a v10 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A current-schema reviewed advance

- **WHEN** a v10 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded

## MODIFIED Requirements

### Requirement: The trace gate requires a completed turn with provable provenance

`bsim check --gate trace` SHALL require the linked session log to carry an
`agentPreset: lead` header whose `session.cwd` resolves to the run directory,
the Lead tool face, an assistant message, and a last turn that ended with
`turn/end`. It SHALL NOT require prompt prose or a persona string. A missing
`cwd`, a different run's `cwd`, a failed or aborted last turn, or an unreadable
log SHALL fail the gate.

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

`bsim publish` SHALL set `accepted_working_view` only when FINAL exists and present evidence resolves to it. The evidence contract (log, receipt, reconciliation, `receipt-only`) is owned by `run-protocol` `Publish accepts a portable present receipt`; this gate SHALL pass only on that contract's accept result. Missing evidence or a failing reconciliation SHALL fail without changing status.

#### Scenario: Present recorded for FINAL

- **WHEN** a closed run has FINAL and its session log contains a
  `deliverables/presented` event naming that file
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: No present record

- **WHEN** the closed run has neither a matching receipt nor a log record
- **THEN** publish fails naming both locations, status is unchanged, and a FAIL
  row is appended

#### Scenario: Present names another file

- **WHEN** the only present event names a different path
- **THEN** publish fails; type alone does not satisfy the contract

#### Scenario: Unset DSH_HOME

- **WHEN** `DSH_HOME` is unset and a matching receipt exists
- **THEN** publish accepts the receipt instead of failing on the missing home

#### Scenario: Receipt without a readable log

- **WHEN** no session log is readable and `logs/present.jsonl` has a receipt for
  the linked session and FINAL
- **THEN** `bsim publish` sets `accepted_working_view`

#### Scenario: Receipt disagrees with the log

- **WHEN** a readable log exists and the receipt's `seq` does not match a
  `deliverables/presented` event for the linked session
- **THEN** publish fails closed and names the receipt path and the log path

### Requirement: The pack gate fails a mismatched agent pack

`bsim check --gate pack` SHALL pass when the current pack identity matches the run's recorded `agent_pack` or the run carries a matching `pack_accept`, and SHALL fail closed when the case schema is outside the supported range. It SHALL fail with both identities on an unaccepted mismatch, report `unpinned` for a v9 run without the field, and be included in `--gate all`/`--gate full`. The gate SHALL NOT write state.

#### Scenario: Matching identity

- **WHEN** the run's `agent_pack` equals the current pack name, version, and
  digest
- **THEN** `bsim check --gate pack` reports PASS and appends no failure row

#### Scenario: Mismatched identity

- **WHEN** the current pack digest differs from the run's recorded digest and no
  `pack_accept` matches
- **THEN** the gate fails naming both digests and `bsim advance` does not proceed

#### Scenario: Accepted identity

- **WHEN** a same-schema case carries `pack_accept` for the current identity
- **THEN** the gate passes and the result names the acceptance

#### Scenario: Legacy identity

- **WHEN** a v9 run has no `agent_pack`
- **THEN** the gate reports `unpinned` with a warning and does not claim a pass

#### Scenario: Maximal audit includes the pack gate

- **WHEN** `bsim check --gate all` runs
- **THEN** the result part list includes `pack`
