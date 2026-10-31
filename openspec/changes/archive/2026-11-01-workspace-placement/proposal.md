# Proposal: workspace-placement

## Why

BizSim places product state in a side-placed case root (`~/BizSim/cases`), so a
user's artifacts live outside the project they belong to. The product's promise
is that its capabilities apply to the user's own workspace; that needs the
workspace to be the session's immutable `header.cwd` and the run bundle to live
inside it. This change moves the directory contract and its discovery only; the
creation and lifecycle surfaces follow in `workspace-creation` and
`workspace-lifecycle`.

## What Changes

- A **workspace** is a user-owned project directory; its **run set** is
  `<workspace>/runs/`; a run bundle is `<workspace>/runs/case-<slug>/`.
- `bsim setup` resolves and records a default workspace (`--workspace`,
  `BSIM_WORKSPACE`, record) instead of a case root; it creates no data root.
- `--data` keeps working as a deprecated legacy root (one warning, removed in
  0.3.0, T-022); new setups record `workspace`.
- `bsim list` / `bsim index` resolve in the order explicit path,
  `BSIM_WORKSPACE`, the setup record's `workspace`, the nearest ancestor whose
  `runs/` qualifies, then fail with actionable commands.
- A qualifying run set is a `runs/` directory holding `.bizsim.json` or at least
  one direct child with `state.json`; `bsim adopt` copies a legacy case into a
  workspace and records the source.
- 明确不做：no creation-surface change (`init --workspace`, `setup --create`
  land in `workspace-creation`), no archive/index relocation
  (`workspace-lifecycle`), no session binding or cockpit change, no automatic
  migration of existing cases, no second registry.

## Capabilities

### New Capabilities

- none: `deployment` owns where the data lives and how it is discovered;
  `run-protocol` owns entry and discovery.

### Modified Capabilities

- `deployment`: default placement becomes a workspace; discovery consults the
  workspace and the run set; run data stays inside a user workspace.
- `run-protocol`: entry resolution and discovery are workspace-based, and
  `adopt` relocates a legacy case explicitly.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/env.mjs`,
  `commands/setup.mjs`, `commands/runs.mjs`, `src/lib/paths.mjs`,
  `src/lib/case-archive.mjs`, plus tests.
- Compatibility: `BSIM_CASES` and `--data` stay readable with a deprecation
  warning through 0.2.x (removed 0.3.0, T-022); existing setup records stay
  schema 2 with an optional `workspace`.
- Acceptance: the four requirement scenarios, plus `pnpm verify`, `pnpm test`,
  `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-11-01-workspace-placement`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: one change may carry at most two capabilities and four added or
  modified requirements; placement needs three deployment requirements and one
  run-protocol requirement, while creation and lifecycle need their own four.
- not_split_because: the three changes are one data model's faces; splitting
  placement from discovery would leave half the CLI on the old root.
- landing_order: `workspace-placement` -> `workspace-creation` -> `workspace-lifecycle`

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/env.mjs` (resolver) and `src/lib/paths.mjs` (guards)
- seam: config
- bounded question: where does a run bundle live and how is that directory found
- adjacent contracts: creation (`workspace-creation`), archive/index (`workspace-lifecycle`)
- evidence seam: keyless CLI tests plus the P0 composition evidence
- not in scope: session binding, cockpit, manual rewrite
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-11-01
- decision: approved
- conditions: recommended values of DR-1/2/3/6/7/9/10; schema 2 stays; `--data` fails with an actionable message; `BSIM_CASES` stays read-compatible
- decision_id: D89

## Routing

- class: protected
- single home: `openspec/specs/deployment/spec.md` + one `run-protocol` delta
- discovery entry: `bsim setup`, `bsim list`, `bsim index`, `bsim adopt`
- earliest capture layer: the resolver in `env.mjs`, before any command reads a root
