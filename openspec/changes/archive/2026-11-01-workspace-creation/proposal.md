# Proposal: workspace-creation

## Why

`workspace-placement` made discovery workspace-based but creation still writes a
case root and `bsim init` still takes a bare run directory. A user cannot yet
create a review inside their own project. This change moves the write path:
setup prepares a workspace, `init` creates `<workspace>/runs/case-<slug>`, and
the cockpit create route requires a workspace instead of a global root.

## What Changes

- `bsim setup --workspace W --create` may create `W` when missing; a missing
  workspace without `--create` still fails with an actionable message.
- `bsim init --workspace W [--slug s]` creates `W/runs/case-<slug>` and writes
  `runs/.gitignore` (`*`) plus `runs/.bizsim.json`; the positional run
  directory form is gone.
- `POST /bizsim/cases/new` requires a `workspace` field, validates it with the
  same guards, and writes only under `<workspace>/runs/`.
- `bsim init` refuses pack roots, the home, and every DSH-owned root.
- 明确不做：no archive/index movement, no session binding, no cockpit UI
  change, no automatic workspace creation from the page.

## Capabilities

### New Capabilities

- none: `deployment` owns setup and the create route; `run-protocol` owns init.

### Modified Capabilities

- `deployment`: setup and the create route accept a workspace and create no
  global root.
- `run-protocol`: a run bundle is created only inside an existing workspace.

## Impact

- Owner files: `scripts/bsim/commands/setup.mjs`, `commands/lifecycle.mjs`
  (init), `src/lib/init.mjs`, `src/cockpit/new-case.mjs`, `src/lib/paths.mjs`.
- Compatibility: an existing legacy root still works through `adopt`; `init`
  positional form is removed in 0.2.0 with an actionable error.
- Acceptance: the four scenario sets plus `pnpm verify`, `pnpm test`,
  `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-11-01-workspace-placement`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: placement (4M) and lifecycle (4M) already fill their ceilings;
  creation carries four requirements of its own across two capabilities.
- not_split_because: setup, init and the create route share one write contract;
  splitting them would leave one surface writing the old location.
- landing_order: `workspace-placement` -> `workspace-creation` -> `workspace-lifecycle`

## Change Focus

- primary owner: `scripts/bsim/commands/lifecycle.mjs` (init) and `src/lib/init.mjs`
- seam: config
- bounded question: where may a run bundle be created, and what must exist first
- adjacent contracts: discovery (`workspace-placement`), lifecycle (`workspace-lifecycle`)
- evidence seam: keyless CLI tests plus a temp-home setup run
- not in scope: session binding, cockpit copy, archive
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md` + one `run-protocol` delta
- discovery entry: `bsim setup`, `bsim init`, `POST /bizsim/cases/new`
- earliest capture layer: the workspace guard in `src/lib/paths.mjs`
