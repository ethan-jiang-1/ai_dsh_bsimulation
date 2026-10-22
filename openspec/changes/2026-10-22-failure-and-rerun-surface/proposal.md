# Proposal: 2026-10-22-failure-and-rerun-surface

## Why

`blocked` and `superseded` are in the status enum but no command writes them;
`state.iteration` is initialized and never changes; the playbook is a happy
path; `FEEDBACK.md` has a disposition but no route. A true blocker forces a
forbidden mid-phase ask or faked progress, and a rerun leaves old evidence
looking current.

## What Changes

- Add `bsim block <run> --reason`: it appends a `human_decision` feedback row and
  a journal entry; it does **not** set the status. `bsim status` warns on the
  pending request.
- Add `block_disposition` (`block|resume|supersede`), allowed at any non-closed
  phase. A human sets `blocked`, clears it, or makes the run terminal
  `superseded`. `advance` refuses while blocked; other decisions are refused.
- Add `bsim rerun <run> --reason` for v4+ runs at `simulated|reviewed|validated`:
  archive the prior evidence to `history/iter-<old>/`, restore templates,
  increment `iteration`, return to `basis`, clear `basis_digest`/active
  candidate/active decision. Keep `input/`, `basis/`, the record, and the
  session pointer.
- Add a finite `route` to `FEEDBACK.md` (`polish|rerun|new_run|new_project|human_decision`)
  and `bsim feedback --route`.
- Add the failure-repair and H0/H1/H2 route tables to the playbook.
- No run-contract bump: the commands are additive; `rerun` requires v4+.
- 明确不做：no second event log, no 17 playbooks, no pause command, no agent
  self-declared block or supersede.

## Capabilities

### New Capabilities

- none: `run-protocol` owns phase/status control and the failure surface.

### Modified Capabilities

- `run-protocol`: block disposition, rerun, and the feedback route.

## Impact

- Owner files: `src/lib/ledger.mjs`, `scripts/bsim/commands/{ledger,rerun,lifecycle}.mjs`,
  `human/FEEDBACK.md`, run manual/NODES, playbook, design/50/70, tests.
- Compatibility: additive; old runs can use block/feedback; rerun needs v4+; no
  state migration.
- Acceptance: a block request does not change status; a human block blocks
  advance and other decisions; resume/supersede work; rerun archives and returns
  to basis; an unknown feedback route fails.

## Decomposition

- source_issue: `2026-10-22-failure-and-rerun-surface`
- change_count: 1
- why_this_many: block, rerun, feedback routing, and the playbook are one failure
  surface.
- not_split_because: a block command without the playbook leaves the agent blind;
  a playbook without rerun is prose.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: protocol
- bounded question: can a run fail honestly and restart at the material Basis?
- adjacent contracts: I4 (iteration binding), I3 (status/phase), the playbook.
- evidence seam: `tests/lib/failure-rerun.test.mjs`.
- not in scope: a pause command, an agent-declared block, a second event log.
- triggered policies: none: no policy file applies; this is the `run-protocol`
  failure surface.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/ledger.mjs`,
  `packages/bizsim-pack/scripts/bsim/`, the feedback template, the playbook,
  design/guides, `docs/`.
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-failure-and-rerun-surface.md`
- earliest capture layer: a keyless test in `tests/lib/failure-rerun.test.mjs`
