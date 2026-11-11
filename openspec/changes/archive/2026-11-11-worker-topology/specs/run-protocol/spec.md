# Spec Delta

## MODIFIED Requirements

### Requirement: The trace gate identifies a Lead run without prompt prose

The `trace` gate SHALL pass when the linked log has `agentPreset: lead`, the
Lead tool face (`ask_user_question`, `present`, `analyst`, `critic`, `panelist`,
`validator`), an assistant message, and a last `turn/end`. It SHALL NOT require
a specific system-prompt string.

#### Scenario: A Lead run without the prose marker

- **WHEN** the log has the Lead preset and role tool face but the system text
  does not contain a BizSim persona string
- **THEN** the trace gate passes

#### Scenario: A missing tool face

- **WHEN** the log omits `present`
- **THEN** the trace gate fails and names the missing tool

#### Scenario: A non-Lead preset

- **WHEN** the log records another preset
- **THEN** the trace gate fails

#### Scenario: A removed team tool is not required

- **WHEN** the log has the four role tools and no `spawn_teammate`
- **THEN** the trace gate does not fail for the absent team tool

## ADDED Requirements

### Requirement: Full runs use fixed subagent roles

A full run (`quick_review`, `stress_test`, `decision_review`) SHALL start its
analyst, critic, panelist, and validator work through the fixed role subagent
tools, each bound to its Agent Preset at depth 1. A role child SHALL record its
own `agentPreset`; the Lead preset SHALL NOT expose a generic subagent tool that
can inherit the Lead composition.

#### Scenario: A fixed role child

- **WHEN** the Lead starts the `panelist` tool
- **THEN** the child records `agentPreset: panelist` and the panelist persona

#### Scenario: A generic fallback

- **WHEN** the Lead preset exposes a generic subagent tool instead of the fixed
  role tools
- **THEN** the preset test fails naming the generic tool
