# Spec Delta

## MODIFIED Requirements

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL include a child-session evidence block for each
child of the linked Lead with `agentPreset`, `delegationDepth`, and subagent
label, and SHALL enforce the full-run role set. It SHALL reject a child whose
`agentPreset` is `lead` or outside `analyst`/`critic`/`panelist`/`validator`,
and SHALL require at least one analyst and one critic for `quick_review`, one
panelist for `stress_test`, and one validator for `decision_review`. A child log
that cannot be read SHALL be unavailable and SHALL fail the role-set check.

#### Scenario: A panelist child is reported

- **WHEN** the linked Lead has a readable child with `agentPreset: panelist`
- **THEN** the trace gate result includes the child, its preset, and its depth

#### Scenario: A Lead-preset child is a warning

- **WHEN** a full-run Lead has a readable child with `agentPreset: lead`
- **THEN** the trace gate fails naming the role-clone child

#### Scenario: A missing required role fails

- **WHEN** a `decision_review` has no validator child
- **THEN** the trace gate fails naming the missing role

#### Scenario: An unreadable child is unavailable

- **WHEN** a child directory exists but its log cannot be read
- **THEN** the trace gate reports the child as unavailable and fails the role-set
  check
