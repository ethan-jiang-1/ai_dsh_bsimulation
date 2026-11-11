# Proposal: run-goal-contract

## Why

`tool-goal` is mounted on the Lead but no persona, skill, or spec says when to
use it. A governed run is a multi-turn objective across H0/H1/H2; without a goal
the Lead stops at every turn boundary and depends on the human to say
"continue". With an uncontrolled goal, the round driver can continue while a
checkpoint answer is pending and advance past the human gate.

The goal authority also constrains the design: `create_goal` requires a direct
human `user/message`, and a timely `ask_user_question` answer is a tool result.
A phase goal created after H1/H2 is therefore not reliable. The only native
shape is one run-level goal created at the first human turn, with H0/H1/H2 as
in-turn gates.

## What Changes

- The Lead creates one persisted goal at the first human turn, before H0, with
  an objective that names the run's published completion and the HITL contract:
  a pending Ask is not permission to advance; H0/H1/H2 are hard gates; the goal
  completes after `bsim publish`/close and is blocked only for a concrete hard
  stop.
- The goal yields at a pending checkpoint: no phase advance, no `state.json`
  write, no operator-owned human decision; the goal may be blocked after the
  same condition persists and resumed by the human.
- The trace projection and gate read `goal/change`: a closed/accepted run
  requires one goal with a non-empty objective and `complete`; a blocked run
  requires `complete`/`blocked`; a missing goal fails.
- 明确不做：不把 goal 当 phase/重试调度器；不在 H1/H2 后创建新 goal；不改变
  PEV 的 attempts（那是 gate 的计数）；不新增状态文件。

## Capabilities

### New Capabilities

- none: `run-protocol` and `run-gates` own the behavior.

### Modified Capabilities

- `run-protocol`: one run-level goal created at the first human turn, with the
  HITL contract, completion, block, and resume semantics.
- `run-gates`: the trace gate requires the goal lifecycle at close.

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/preset.patch.yml`,
  `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`,
  `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`,
  `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`,
  `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`,
  `packages/bizsim-pack/src/lib/session-log.mjs`,
  `packages/bizsim-pack/src/lib/trace.mjs`,
  `packages/bizsim-pack/src/lib/gates/trace.mjs`,
  `docs/design/60-intent-carriers.md`, `docs/design/70-feedback-and-traces.md`,
  tests/fixtures.
- Compatibility: a closed run without a goal now fails the trace gate; this is
  the intended contract. A session resume is disarmed until the human says
  "continue".
- Acceptance: a real Lead session has a goal create at the first turn; a goal
  round starts; a pending H0 ask does not advance; publish completes the goal;
  restart disarms it; a hard stop blocks it; a missing goal fails at close.

## Decomposition

- source_issue: `2026-11-11-run-goal-contract`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: the goal lifecycle across the run, its HITL boundary, and the trace evidence.
- not_split_because: a skill without the trace gate is unobservable; a trace gate without the skill has no goal to read.
- landing_order: run-goal-contract

## Change Focus

- primary owner: the Lead goal lifecycle and the trace gate
- seam: protocol
- bounded question: can one run-level goal keep the run alive across turns
  without bypassing H0/H1/H2?
- adjacent contracts: trace/session summary, intake/simulate/deliver skills,
  goal authority.
- evidence seam: `goal/change` events in the Lead log.
- not in scope: PEV attempts, team, panel.
- triggered policies: openspec/policies/human-decision-boundaries.md; openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/trace.mjs`
- discovery entry: `bsim trace` / `bsim check --gate trace`
- earliest capture layer: the Lead session's `goal/change` event
