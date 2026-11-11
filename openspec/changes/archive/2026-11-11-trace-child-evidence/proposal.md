# Proposal: trace-child-evidence

## Why

The trace gate reads only the linked Lead session log. The run's child
sessions (teammates and subagents) are not part of the evidence, so a role
face can change without any gate noticing. `session-log.mjs` also tries to read
`agentPreset` from `team/member` events, but that event carries only
`id/name/description/provider/context/phase`; the lookup can never hit. The only
real source is each child's own `session` header.

This is the prerequisite for `worker-topology`: the composition change must be
observable in child headers before it can be enforced.

## What Changes

- `summarizeSessionLog` records `parentSession`, `origin`, `delegationDepth`,
  and the subagent descriptor label.
- `bsim trace`/`writeTrace` and the `trace` gate enumerate child sessions whose
  `parentSession` is the linked Lead and report their `agentPreset`, depth, and
  label. A child that records `agentPreset: lead` is reported as a role-clone
  warning; the hard role-set requirement lands in `worker-topology`.
- The `session-log.mjs` `team/member` preset lookup is removed; team events
  remain a count only.
- 明确不做：不改变 Lead preset、不删除 team 行、不把 child 角色集设为硬失败；不把
  session log 复制进 run bundle。

## Capabilities

### New Capabilities

- none: `run-protocol` and `run-gates` already own the trace gate.

### Modified Capabilities

- `run-protocol`: the trace-gate requirement records child sessions and their
  preset/depth/label, and treats a Lead-preset child as a warning.
- `run-gates`: the provenance requirement enumerates child sessions; an
  unreadable child is `unavailable`, not a pass.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `packages/bizsim-pack/src/lib/trace.mjs`,
  `packages/bizsim-pack/src/lib/gates/trace.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`,
  `docs/design/70-feedback-and-traces.md`, tests and fixtures.
- Compatibility: old logs without child sessions keep passing; a child log that
  cannot be read is reported as unavailable. No state or bundle format change.
- Acceptance: a child fixture with `agentPreset: panelist` is named by
  `bsim trace --json` and the trace gate; a child with `agentPreset: lead`
  produces a role-clone warning; the existing Lead-face checks still pass.

## Decomposition

- source_issue: `2026-11-11-worker-topology-native`
- change_count: N
- this_change: 1/N
- carried_issues: none
- why_this_many: trace evidence is a prerequisite for the composition change; the other two changes own the preset rows and the distribution cleanup.
- not_split_because: the composition cannot be verified without child headers; the trace change is independently landable and leaves the old Lead face intact.
- landing_order: trace-child-evidence, worker-topology, distribution-drop-agent-team

## Change Focus

- primary owner: trace projection and trace gate
- seam: gate
- bounded question: can the trace evidence name a child session's preset and depth without changing the composition?
- adjacent contracts: `run-protocol` trace gate; `run-gates` trace provenance; `docs/design/70`; `bsim trace` output.
- evidence seam: DSH session log child headers; no new state.
- not in scope: role-set enforcement, team removal, PEV, goal.
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/trace.mjs`
- discovery entry: `bsim trace` / `bsim check --gate trace`
- earliest capture layer: child `session` header
