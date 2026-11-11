# Design

## Context

The Lead preset mounts `tool-goal`; no persona/skill/spec uses it. `create_goal`
requires a direct human `user/message`; a timely `ask_user_question` answer is a
tool result, so a phase goal after H1/H2 is not reliable. The trace summary
currently reads no goal events, and the trace gate does not require a goal.

## Goals / Non-Goals

- Goal: one run-level goal created at the first human turn, with an objective
  that names the published completion and the HITL contract.
- Goal: H0/H1/H2 are in-turn gates; a pending Ask does not authorize a phase
  advance or a state write; the goal completes at publish and blocks only for a
  concrete hard stop.
- Goal: the trace projection/gate reads the goal lifecycle at close.
- Non-goal: phase goals, goal-driven retry/PEV attempts, a second state file.

## Decisions

- The goal objective is the run completion, not the PEV quality verdict or the
  phase; PEV attempts remain gate-counted.
- The Lead creates the goal at the first human turn (before H0) and never from
  a tool result. A session resume/fork is disarmed; the human re-arms it.
- A pending H0/H1/H2 Ask is a stop for phase/state changes. The goal may stay
  active and do read-only preparation, or be blocked after the same condition
  persists; a human turn resumes a blocked goal.
- The trace summary records `goal` (id, objective, phase, max, rounds); the
  trace gate requires a terminal goal at close. A missing goal is a failure,
  not a warning.
- The skills name the create/complete/block points; the Lead persona carries
  the HITL contract.

## Alternatives

- Phase goals after each checkpoint: the direct-human authority check rejects a
  create from a tool-result turn; rejected.
- No goal: the run stops at each turn boundary and depends on repeated human
  "continue"; rejected.
- Pause/resume around each HITL: pause is human-owned and the model cannot
  resume a paused goal; rejected.
- Goal as a retry counter: PEV attempts and goal rounds are different units;
  rejected.

## Risks / Trade-offs

- Goal rounds can spin while a checkpoint is pending: the contract forbids
  phase/state changes and permits a blocked report; the goal round budget is a
  safety net, not a schedule.
- Old closed runs without a goal fail the trace gate: intended; the run is
  already historical.
- A goal is a session fact, not a run-bundle fact; a portable run without its
  DSH home reports unavailable at close rather than a false pass.

## Migration Plan

New runs create the goal at the first turn. Old runs are history; their trace
gate fails the missing goal, which is the honest evidence. No state migration.
