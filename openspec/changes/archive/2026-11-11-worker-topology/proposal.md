# Proposal: worker-topology

## Why

The product promises an independent roster (Lead, analyst, critic, panelist,
validator), but the full run's collaboration channel is Agent Teams, whose
members inherit the Lead's preset: `agentPreset: lead`, the Lead persona, and
the full Lead tool face. The analyst/critic presets are not used on the main
path, and the docs' role table describes a face the run does not execute. The
controlled composition probe (see the research card) shows the native shape:
four fixed `tool-subagent` instances, one per role, plus the base subagent
control rows, produce the role header, preset, narrow tool face, and persona.

This change makes that shape the only full-run topology and removes the
experimental Agent Teams rows.

## What Changes

- The Lead preset mounts four fixed `tool-subagent` instances: `analyst`,
  `critic`, `panelist`, `validator`, each with `agentPreset` set, `maxDepth: 1`.
  It also mounts `tool-subagent-control` and `tool-subagent-control/list-agents`
  so the Lead can `send_message`/`list_agents`/`interrupt_agent` its children.
- The bundle no longer inserts `agent-team` or `tool-agent-team`.
- The trace gate requires the fixed role tool face and the role-set child
  evidence; a child with `agentPreset: lead` is an error for a full run.
- The run skills/docs describe fixed role workers instead of teammates/tasks.
- The distribution smoke test is updated to the new rows; its requirement delta
  lands in `distribution-drop-agent-team`.
- 明确不做：不新增 goal 合同（`run-goal-contract`）、不改 PEV 的 hook/attempts
  合同（`pev-evidence-contract`）、不删除 `deployment` 的 one-of-two 场景或
  package peer deps（`distribution-drop-agent-team`）。

## Capabilities

### New Capabilities

- none: `run-protocol` and `distribution` own the behavior.

### Modified Capabilities

- `run-protocol`: the trace-gate requirement's Lead face becomes the four fixed
  role tools; a full run requires the fixed role tools.
- `run-gates`: the trace gate's child evidence becomes a role-set requirement;
  a Lead-preset child, an unknown preset, or an unreadable child fails.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`,
  `packages/bizsim-pack/presets/lead/preset.patch.yml`,
  `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`,
  `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`,
  `packages/bizsim-pack/src/lib/gates/trace.mjs`,
  `checks/release/profile-smoke.mjs` (test only), `docs/design/20-roles.md`,
  `docs/design/10-architecture.md`, `docs/design/70-feedback-and-traces.md`,
  tests/fixtures.
- Compatibility: a full run now needs the four role tools; an old run whose
  children are `agentPreset: lead` fails the trace gate. The team rows are no
  longer inserted; the distribution change removes the now-dead package/docs
  ownership.
- Acceptance: a real Lead header has `analyst/critic/panelist/validator` and
  the control tools, no `spawn_teammate`/`team_task_*`; a child header is
  `agentPreset: panelist` with the panelist persona; a quick_review with
  analyst/critic passes the trace gate; a Lead-preset child fails.

## Decomposition

- source_issue: `2026-11-11-worker-topology-native`
- change_count: N
- this_change: 2/N
- carried_issues: none
- why_this_many: the trace evidence change is the prerequisite; this change owns the preset rows and the role-set gate; the distribution change owns the package/docs/one-of-two cleanup.
- not_split_because: the composition and its trace/gate face must land together, or the fix is unobservable; the distribution cleanup can follow once the rows are gone.
- landing_order: trace-child-evidence, worker-topology, distribution-drop-agent-team

## Change Focus

- primary owner: Lead preset and trace gate role face
- seam: config
- bounded question: can the full run run on fixed subagent roles with no team, and can the trace gate prove each role face?
- adjacent contracts: trace gate, skills, scaffold reference, distribution smoke.
- evidence seam: child session headers.
- not in scope: goal, PEV evidence, package peer docs.
- triggered policies: openspec/policies/simple-reliable-control.md; openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- discovery entry: the Lead preset / a run's session header
- earliest capture layer: preset composition
