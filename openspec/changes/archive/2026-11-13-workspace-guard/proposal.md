# Proposal: workspace-guard

## Why

The write guard `assertWorkspace` refuses a run set (`<project>/runs`), the
pack, and DSH-owned roots, but it accepts a **run bundle** (a case directory
with `state.json`) and the filesystem root. Observed defect:
[`BUG-033-workspace-guard-accepts-run-bundle`](../../../../_backlog/_archive/bugs/BUG-033-workspace-guard-accepts-run-bundle.md)
(P1). `bsim init --workspace <project>/runs/case-outer` creates
`<case-outer>/runs/case-inner`; `POST /bizsim/run-settings` writes
`<case-outer>/runs/_run-settings.json`; `assertWorkspace('/')` returns `/`.
Those paths scatter product data where no run list or settings page can find
it, and they violate the one-workspace/one-run-set boundary.

## What Changes

- `assertWorkspace` rejects a target that is a run bundle (`state.json` at the
  root), naming the parent project directory, and rejects the filesystem root.
- `bsim init`, `createCase`, and `POST /bizsim/run-settings` keep sharing this
  one guard; no new path or second check.
- Tests cover the run-bundle and root refusals plus the existing run-set and
  normal-empty-project paths.
- 明确不做：changing what a valid empty project is; refusing a workspace under
  the OS home (D67 allows it); adding a second guard to one command.

## Capabilities

### New Capabilities

- none: `run-protocol` already owns workspace/run-set placement.

### Modified Capabilities

- `run-protocol`: `A case cannot be created inside a DSH-owned root` also names
  a run bundle and the filesystem root as refused workspaces.

## Impact

- Owner files: `src/lib/workspace.mjs`, `tests/cli/workspace-resolve.test.mjs`,
  and negative-path tests in `tests/cli/case-creation.test.mjs` /
  `tests/lib/cockpit/cockpit-cases.test.mjs`.
- Compatibility: an existing run bundle used as `--workspace` was never a
  supported project; the error is now actionable instead of silently nesting.
  A valid empty project directory and a normal project stay accepted.
- Acceptance: `pnpm test`, `pnpm verify:fast`; the new negative tests fail
  before the fix and pass after it.

## Decomposition

- source_issue: `BUG-033-workspace-guard-accepts-run-bundle`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one defect in one guard.
- not_split_because: the guard already has one implementation; splitting the
  three callers would add a second rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-protocol` (workspace placement)
- seam: protocol
- bounded question: What paths must never be accepted as a project workspace by
  a write command?
- adjacent contracts: cockpit settings route (it uses the same guard); D89/D90
  run set; D67 OS-home exception.
- evidence seam: one keyless guard test plus CLI/route negative tests.
- not in scope: a new workspace registry; rejecting `/tmp`; changing case slug
  rules.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `assertWorkspace` in `src/lib/workspace.mjs`
- discovery entry: `bsim init` / `createCase` / run-settings route
- earliest capture layer: the workspace input guard
