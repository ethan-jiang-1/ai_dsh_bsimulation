# Proposal: workspace-writes-refuse-run-set

## Why

The read path now refuses a run set passed as a workspace. The write path does
not: `bsim init --workspace <project>/runs` creates `<project>/runs/runs/case-x`,
a parallel run set that no `bsim list` or `bsim doctor` looks at. The product
quietly scatters its data and then cannot find it.

The rule exists in one function (`workspaceOfInput`) and the write entries use a
different one (`assertWorkspace`), which checks existence and protected roots but
not run-set shape. Five write entries share it: `init`, `setup`, `adopt`, the
host new-case route, and (through `setup`) the recorded deployment.

## What Changes

- The run-set refusal moves into one helper, `refuseRunSet(resolved, shown)`, and
  both `assertWorkspace` (write paths) and `workspaceOfInput` (read paths) call
  it, so one judgement decides for all of them.
- `bsim init`, `bsim setup`, `bsim adopt`, and `POST /bizsim/cases/new` refuse a
  run set with the parent directory named, before any write.
- Negative tests at the CLI (`init`) and at the host route.
- 明确不做：不改 run-set 的判据（marker 或 `state.json` 子目录），不自动把 run set
  规范化成父目录，不改 `list`/`doctor` 已达成的行为。

## Capabilities

### New Capabilities

- none: `deployment` owns workspace resolution and case creation.

### Modified Capabilities

- `deployment`: one ADDED requirement covering the write side of the same rule.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/workspace.mjs`,
  `tests/cli/init-workspace.test.mjs`, `tests/lib/cockpit/new-case.test.mjs`,
  `docs/spec-trace.md`.
- Compatibility: an input that used to create a nested run set now fails with a
  remedy. Project directories, ancestors and recorded workspaces are unchanged.
- Acceptance: the negatives plus `pnpm verify`, `pnpm test`, `pnpm openspec:check`
  green.

## Decomposition

- source_issue: `2026-11-03-init-writes-a-nested-run-set`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one rule, one helper, five entries that already share a guard.
- not_split_because: fixing one entry would leave the other four scattering data.
- landing_order: workspace-writes-refuse-run-set

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md`
- seam: state
- bounded question: who decides that a path is not a workspace, for writers too?
- adjacent contracts: `run-protocol` (where a run may live), `distribution` (where
  the product writes)
- evidence seam: `tests/cli/init-workspace.test.mjs` (a run set refused, nothing
  written) and `tests/lib/cockpit/new-case.test.mjs` (the host route refuses)
- not in scope: the classifier, the markers, read-command behaviour
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `docs/design/10-architecture.md` (workspace, run set, session)
- earliest capture layer: `bsim init --workspace <run set>`
