# Proposal: distribution-drop-agent-team

## Why

`worker-topology` removed the `agent-team`/`tool-agent-team` rows from the
bundle and moved full-run roles to fixed subagent tools. The package manifest,
the install smoke, the generated manual, the README/guides, and D100 still
describe the pack as an Agent Teams owner. The release surface now claims a
dependency it no longer inserts, and the clean-profile smoke asserts rows the
bundle must not contain.

The official `agent-team-profile` bundle still conflicts with this pack, but for
a different reason: it disables `tool-subagent*`, which the pack's fixed role
tools need. The refusal predicate stays; its rationale and docs change.

## What Changes

- Drop the two experimental Agent Teams peer dependencies and the `agent-team`
  keyword from `packages/bizsim-pack/package.json`.
- Remove the team-row assertions from the profile smoke, the generated manual,
  the pack README, and the conformance/distribution guides; assert the preset
  rows and `bizsim-hitl-answerer` and reject a stale team row.
- Keep `agentTeamOwnerConflict` (official profile + pack) and the
  `deployment` one-of-two scenario; update its reason to the `tool-subagent*`
  disablement, not shared row ownership.
- Update D100/67/68/README; regenerate `_dist/安装手册.md`.
- 明确不做：不删除 one-of-two 保护、不改 PEV/goal、不改 worker topology。

## Capabilities

### New Capabilities

- none: `distribution` owns the clean-profile contract.

### Modified Capabilities

- `distribution`: the clean-profile smoke asserts the preset rows and
  `bizsim-hitl-answerer`, rejects `agent-team`/`tool-agent-team`, and never
  writes the global home or binds a product port.

## Impact

- Owner files: `packages/bizsim-pack/package.json`,
  `packages/bizsim-pack/README.md`, `checks/release/profile-smoke.mjs`,
  `checks/release/export-dist.mjs`, `docs/guides/67-dsh-pack-conformance.md`,
  `docs/guides/68-distribution.md`, `docs/guides/62/66`, `docs/decisions.md`,
  `_dist/安装手册.md` (generated).
- Compatibility: the pack no longer requires the experimental team packages;
  the official team profile is still refused because it disables the fixed
  subagent tools.
- Acceptance: `--dump-config` has the preset rows and `bizsim-hitl-answerer`,
  no team rows; `bsim setup/doctor/start` still refuse the official profile;
  the generated manual and README agree.

## Decomposition

- source_issue: `2026-11-11-worker-topology-native`
- change_count: N
- this_change: 3/N
- carried_issues: none
- why_this_many: the composition and trace face are the first two changes; this change owns the package, install smoke, generated manual, and conformance docs that still name the removed rows.
- not_split_because: the package/manual/docs are one release surface; keeping them after the rows are gone is a false dependency.
- landing_order: trace-child-evidence, worker-topology, distribution-drop-agent-team

## Change Focus

- primary owner: package manifest and install docs
- seam: distribution
- bounded question: can the pack stop depending on the team rows while still refusing the official profile that disables its subagent tools?
- adjacent contracts: profile smoke, generated manual, D100/67/68.
- evidence seam: `--dump-config` profile composition.
- not in scope: one-of-two removal, PEV, goal.
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/package.json`
- discovery entry: `README` install / `--dump-config`
- earliest capture layer: package manifest
