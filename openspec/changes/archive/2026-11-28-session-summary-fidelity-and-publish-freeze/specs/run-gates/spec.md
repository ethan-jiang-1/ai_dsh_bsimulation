## MODIFIED Requirements

### Requirement: The trace gate requires a completed turn with provable provenance

`bsim check --gate trace` SHALL require a `lead` session whose log has a `session` header `cwd` = project workspace and a `working-directory/change` `cwd` = run, plus the Lead tool face, visible non-reasoning assistant output, and `turn/end`. It SHALL fail with a diagnostic on missing/foreign paths, cwd-is-run, reasoning-only messages, failed/aborted turns, or unreadable logs.

#### Scenario: Failed last turn

- **WHEN** the log's last terminal event is `turn/failed` or `turn/aborted`
- **THEN** the trace gate fails and names the outcome

#### Scenario: Reasoning-only assistant messages

- **WHEN** all `assistant/message` events carry only `type: 'reasoning'` or `thinking` blocks without visible text
- **THEN** `summarizeSessionLog` excludes reasoning from `assistantText`/`lastAssistant` and `check:trace` fails

#### Scenario: Missing or foreign cwd

- **WHEN** the session header has no `cwd`, its `cwd` is not the project workspace, its working directory is not the run, or its `cwd` is the run itself (legacy cwd-is-run)
- **THEN** the trace gate fails, names the missing/foreign value, and does not accept the session as provenance

#### Scenario: Unreadable log

- **WHEN** the linked log cannot be read
- **THEN** the gate fails with the read error instead of passing
