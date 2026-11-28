## MODIFIED Requirements

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL report each child of the linked Lead with its
`agentPreset`, depth, and label, and SHALL enforce the full-run role set:
`analyst` + `critic` for `quick_review`, plus `panelist` and `validator` for
`stress_test` and `decision_review`. It SHALL reject a `lead`/unknown preset
child and an unreadable child.

#### Scenario: A panelist child is reported

- **WHEN** the linked Lead has a readable child with `agentPreset: panelist`
- **THEN** the trace gate result includes the child, its preset, and its depth

#### Scenario: A Lead-preset child is a warning

- **WHEN** a full-run Lead has a readable child with `agentPreset: lead`
- **THEN** the trace gate fails naming the role-clone child

#### Scenario: A missing required role fails

- **WHEN** a `stress_test` or `decision_review` has no `validator` child
- **THEN** the trace gate fails naming the missing role

#### Scenario: An unreadable child is unavailable

- **WHEN** a child directory exists but its log cannot be read
- **THEN** the trace gate reports the child as unavailable and fails the role-set
  check
