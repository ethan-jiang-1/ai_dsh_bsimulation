# Design

## Context

The composition probe (research card C1-C3) proved the target shape in a
temporary pack: four fixed `tool-subagent` instances, two base control rows, no
team rows, and a panelist child with `agentPreset: panelist` and the panelist
persona. The current Lead preset has one generic subagent row with an allowlist
and the bundle inserts the two Agent Teams rows.

## Goals / Non-Goals

- Goal: one Lead composition with fixed role tools and a trace gate that proves
  the role faces.
- Goal: remove the invisible/experimental team rows and rewrite the run skills
  to the role tools.
- Non-goal: the goal contract, the PEV evidence contract, and the distribution
  package/docs/one-of-two cleanup (separate changes).

## Decisions

- Four fixed instances, not one `subagent` with `allowedAgentPresets`: the
  role is the tool; omission cannot silently inherit the Lead.
- `maxDepth: 1` for every role tool: the leaf presets have no subagent row; a
  nested child is a mistake, not a budget.
- `tool-subagent-control` and `list-agents` are mounted explicitly; the base
  rows do not reach a custom preset.
- The trace gate checks both the Lead face and the child role set; the child
  evidence comes from the trace-child-evidence change.
- A Lead-preset child is an error for a full run, not a warning; the role
  clone is exactly the behavior this change removes.

## Alternatives

- Keep team and rewrite the contract: the authority boundary stays prose and
  the teammate still receives the Lead face; rejected.
- Use workflow fan-out: workflow branches cannot pin an Agent Preset and would
  inherit the Lead composition; rejected.
- Keep one generic subagent with a default panelist: the analyst/critic/validator
  roles still depend on a model-supplied preset; rejected.

## Risks / Trade-offs

- Old runs with team children fail the trace gate: this is the intended break;
  the run is already executed, and the gate is the evidence boundary. Document
  it in the distribution change.
- `send_message`/`list_agents` require the control rows: verified in the probe;
  a missing row is a composition bug the trace face will catch.
- No team task board: the run's files and the Lead's `todo_write`/journal carry
  the plan; the product does not surface the board.

## Migration Plan

New runs use the fixed tools. Old team runs are history; their trace gate fails
the role-clone check, which is the honest evidence. The distribution change
removes the dead package/docs ownership.
