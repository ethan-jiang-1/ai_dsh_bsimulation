# Spec Delta

## ADDED Requirements

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL include a child-session evidence block in its
result: each child of the linked Lead with `agentPreset`, `delegationDepth`, and
subagent label. A readable child with `agentPreset: lead` SHALL be reported as
a role-clone warning; a child log that cannot be read SHALL be reported as
unavailable. The warning SHALL NOT by itself replace the existing Lead checks.

#### Scenario: A panelist child is reported

- **WHEN** the linked Lead has a readable child with `agentPreset: panelist`
- **THEN** the trace gate result includes the child, its preset, and its depth

#### Scenario: A Lead-preset child is a warning

- **WHEN** the linked Lead has a readable child with `agentPreset: lead`
- **THEN** the trace gate result includes a role-clone warning naming the child

#### Scenario: An unreadable child is unavailable

- **WHEN** a child directory exists but its log cannot be read
- **THEN** the trace gate result includes the child as unavailable, not as a pass
