# Proposal: workspace-session-identity

## Why

The data-plane change moved runs to `<workspace>/runs/case-<slug>/`, but the
product still creates the Lead session on the run directory: `createNewCase`
calls `workspaces.create({ path: created.casePath })` and `openCase` opens the
session on the run's registry row. That makes `header.cwd` the run, so the
sandbox write root covers only the run and the product cannot act on the user's
project. The Host has a binding route, but the real client path never uses it.
The cockpit spec still requires the session on the "new case workspace", and the
page has no way to read the startup workspace recorded by `bsim setup`.

This change makes the page and the Host agree on one identity: the session is
created on the project workspace, then bound to the run as its effective working
directory. It is the first of three changes; trace/link and CLI discovery are
change 2, and install/README/manual are change 3.

## What Changes

- The client creates/opens the Lead session on the **project workspace**, then
  calls `POST /bizsim/session/enter` with the run before opening it. It never
  registers `<workspace>/runs/case-<slug>` as a DSH workspace.
- The Cases home groups rows by project workspace and lists its runs; a registry
  row whose path is a run is ignored (or labeled legacy, never treated as a
  project).
- `GET /bizsim/workspace` resolves `BSIM_WORKSPACE` → the selected setup
  record's `workspace.path` → `null`; the client uses it for first-run
  onboarding and falls back to the DSH picker.
- The Host resolution order is explicit binding → single run under the session
  workspace's `runs/` → error. A session whose `header.cwd` is a run is rejected
  with a migration message; it is not a new-model session.
- The existing cockpit requirement "A newly created case opens its own empty
  state" is modified to bind the session to the run and to verify the workspace
  containment + effective directory, not `header.cwd == case`.

- 明确不做：trace/link state writes and CLI discovery (change 2); profile
  install read-back, README, `_dist`, data card and pack rename (change 3); run
  protocol/gate/PEV semantics; a second launcher; legacy compatibility.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: the cases home, new-simulation entry, and new-case empty-state
  requirements now distinguish project workspace from run bundle and bind the
  session to the run.
- `host-boundary`: the session-to-run binding requirement also owns the
  read-only startup-workspace lookup and rejects the old cwd-is-run identity.

## Impact

- Owner files: `packages/bizsim-pack/src/client/client.js`,
  `src/cockpit/cases.mjs`, `src/cockpit/routes.mjs`,
  `src/cockpit/new-case.mjs` (read-only surface only), `src/host/workspace.mjs`,
  `src/host/session-link.mjs`, `src/index.js`.
- Compatibility: breaking. No legacy cwd-is-run session is accepted as a
  new-model session; old runs get a migration message. The user explicitly
  waived compatibility (0.3.0).
- Acceptance: contract tests for the client path, route tests for
  `/bizsim/workspace` and `/bizsim/cases`, host tests for binding precedence, and
  a live page/session probe when a built client is available.

## Decomposition

- source_issue: `2026-11-01-plugin-as-product`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: three independently observable contracts: page/session identity
  (cockpit + host-boundary); workspace path + trace provenance (deployment +
  run-gates); product profile/install/docs (deployment + distribution). Each is
  within the two-capability / four-requirement ceiling and can be reverted on its
  own.
- not_split_because: the client path and the host binding are one user action
  ("open a run"); splitting them is what left the previous integration gap. CLI
  discovery and trace belong to change 2 because they are a different contract.
- landing_order: `workspace-session-identity` → `workspace-path-provenance` →
  `plugin-product-surface`

## Change Focus

- primary owner: cockpit + host-boundary
- seam: ui
- bounded question: on which directory is a new/opened Lead session created, and
  how is it bound to the run?
- adjacent contracts: deployment (create route requires workspace — change 2);
  run-gates (trace provenance — change 2)
- evidence seam: client contract test + `/bizsim/workspace` route test + host
  binding test + real page/session probe
- not in scope: installation, README, manual, pack rename, legacy removal
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/human-decision-boundaries.md,
  openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the cockpit/host-boundary session identity; the page and the Host
  use one `header.cwd = workspace`, `working directory = run` rule.
- discovery entry: `docs/design/40-cockpit.md`, `openspec/specs/cockpit/spec.md`,
  `openspec/specs/host-boundary/spec.md`
- earliest capture layer: contract test on the client source and route test on
  `/bizsim/workspace`; page probe only after a built client exists.
