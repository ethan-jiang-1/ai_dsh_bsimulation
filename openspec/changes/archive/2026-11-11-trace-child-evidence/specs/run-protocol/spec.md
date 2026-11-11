# Spec Delta

## ADDED Requirements

### Requirement: The trace projection reports child sessions

`bsim trace` and `TRACE.md` SHALL enumerate sessions whose `parentSession` is
the linked Lead session, and report each child's `agentPreset`,
`delegationDepth`, and subagent label. A child with `agentPreset: lead` SHALL be
reported as a role-clone warning; a child log that cannot be read SHALL be
reported as unavailable, not as a pass. The projection SHALL NOT copy child
logs into the run bundle.

#### Scenario: A child with its own preset

- **WHEN** a child session records `parentSession` equal to the linked Lead and
  `agentPreset: panelist`
- **THEN** the trace projection names the child with its preset and depth

#### Scenario: A Lead-preset child

- **WHEN** a child session records `agentPreset: lead`
- **THEN** the trace projection reports a role-clone warning naming the child

#### Scenario: An unreadable child

- **WHEN** a child directory exists but its log cannot be read
- **THEN** the trace projection reports the child as unavailable instead of
  omitting it or reporting it as a pass
