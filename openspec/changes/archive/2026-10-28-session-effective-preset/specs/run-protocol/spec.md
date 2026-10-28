# Spec Delta

## ADDED Requirements

### Requirement: The effective agent preset is the last selection event

A session summary SHALL report the `agentPreset` of the last
`agent-preset/selected` event, falling back to the `session` header when no
selection was recorded. The trace gate and the derived trace SHALL use that
effective value.

#### Scenario: A page session switched seats

- **WHEN** a session is created with `standard` and later records
  `agent-preset/selected` `lead`
- **THEN** the summary and the trace gate see `lead`

#### Scenario: No selection event

- **WHEN** a session log has only the header preset
- **THEN** the summary reports the header value

#### Scenario: A selection to another preset

- **WHEN** the last selection is `analyst`
- **THEN** the trace gate fails and names `analyst`
