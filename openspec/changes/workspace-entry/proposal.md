# Proposal: workspace-entry

## Why

The host can bind a session to a run, but the page still opens on a list of
paths it cannot create: a new user has no workspace, the first screen asks for a
question before knowing where the review will live, and the D88 three-line task
statement would be lost if onboarding simply replaced it.

## What Changes

- The cases home lists **BizSim workspaces** (a directory whose `runs/` qualifies)
  and their runs; opening a run creates a session and calls
  `POST /bizsim/session/enter`.
- A first-run onboarding picks an existing project directory with the DSH
  directory picker, registers it through `workspaces.create` (idempotent), and
  writes nothing on cancel.
- The new-simulation entry keeps D88: the three-line task statement, the missing
  input message, and the secret/restricted preflight stay, with the workspace
  choice as one step before them.
- 明确不做：no new host route beyond `?session=`, no second answer path, no
  automatic workspace creation from the page.

## Capabilities

### New Capabilities

- none: `cockpit` owns every surface here.

### Modified Capabilities

- `cockpit`: home, entry, and grouping move to the workspace model.

## Impact

- Owner files: `src/client/client.js`, `src/cockpit/cases.mjs`, `locale/*.json`.
- Compatibility: one-run workspaces keep the current behaviour; a legacy
  cwd-is-run session still projects.
- Acceptance: the three scenario sets plus the page probe and `pnpm test`.

## Decomposition

- source_issue: `2026-11-01-workspace-session`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: three cockpit requirements already fill this change's ceiling;
  the binding landed separately.
- not_split_because: home, entry, and grouping share one navigation model.
- landing_order: `workspace-session` -> `workspace-entry`

## Change Focus

- primary owner: `src/client/client.js` (Cases and New surfaces)
- seam: ui
- bounded question: how does a user get from opening the page to a run inside
  their own project
- adjacent contracts: session binding (done), launch (docs)
- evidence seam: `pnpm test:page:dsh` and a real Chrome pass
- not in scope: host binding, docs rewrite
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: the sidebar Cases/新建推演 tabs
- earliest capture layer: the client `Cases` surface state
