# Proposal: workspace-path-provenance

## Why

The product now has one session identity (change 1), but the path and evidence
layers still carry the old model. `bsim list/index` reject `--workspace` and
implement their own resolver; `new-case` still falls back to `BSIM_CASES` or a
recorded `casesRoot`; `bsim start` swallows resolution errors; the trace gate
requires `session.cwd == run` and the release smoke creates a case with the
retired `--data` and positional `init`. A new-model session can be created but
cannot be proven; a documented command can fail; `pnpm verify` still certifies
the old model.

This change makes one path resolver and one provenance rule, and removes the
legacy discovery contract. It is change 2 of 3; profile install/docs remain
change 3.

## What Changes

- One workspace resolver for `bsim list`, `bsim index`, `bsim doctor` and
  `bsim start`: explicit `--workspace` → `BSIM_WORKSPACE` → setup record's
  `workspace.path` → nearest ancestor with a qualifying `runs/` → fail with
  actionable commands. `BSIM_CASES`, `--data` and `casesRoot` are removed and
  fail with a migration message.
- `POST /bizsim/cases/new` requires a workspace; no legacy root fallback.
- The trace gate accepts the new model: `session` header `cwd` = project
  workspace and `working-directory/change` `cwd` = run. A cwd-is-run session is
  rejected as legacy; a missing/foreign workspace or working directory fails.
- `bsim start` gains `--home`, reports resolution failures, and still starts
  without a workspace so the page can ask.
- The release profile smoke and home-canary smoke use `--workspace` and
  `init --workspace`; a small legacy-rejection test asserts the removed flags.
- 明确不做：profile install read-back, README/`_dist`, data card, pack
  rename (change 3); run protocol/gate/PEV semantics beyond the trace
  provenance sentence; a second launcher; compatibility for `BSIM_CASES`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: one workspace resolver; the create route requires a workspace;
  removed legacy flags fail.
- `run-gates`: the trace gate proves workspace + bound run instead of cwd=run.

## Impact

- Owner files: `scripts/bsim/commands/runs.mjs`, `doctor.mjs`, `start.mjs`,
  `setup.mjs`; `src/cockpit/new-case.mjs`; `src/lib/session-log.mjs`,
  `src/lib/trace.mjs`, `src/lib/gates/trace.mjs`; release smokes.
- Compatibility: none for the legacy path. 0.3.0 removes `BSIM_CASES`,
  `--data`, and `casesRoot`; old runs enter through `bsim adopt` only.
- Acceptance: CLI table for `list/index/doctor/start`, missing-workspace 4xx,
  trace provenance tests, and a green `pnpm verify` whose smoke no longer uses
  the old path.

## Decomposition

- source_issue: `2026-11-01-plugin-as-product`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: the page/session contract (change 1), the path/provenance
  contract (this change), and the profile/install/docs surface (change 3) are
  independently observable and independently revertible. This change is
  deployment + run-gates, within the two-capability ceiling.
- not_split_because: discovery, the create route, and the trace gate all answer
  "which directory identifies this run?"; splitting them left the previous
  three-resolver/old-gate drift.
- landing_order: `workspace-session-identity` → `workspace-path-provenance` →
  `plugin-product-surface`

## Change Focus

- primary owner: deployment + run-gates
- seam: protocol
- bounded question: which directory identifies a run for discovery and evidence,
  and what happens to the old case-root flags?
- adjacent contracts: cockpit create route (change 1); profile install (change 3)
- evidence seam: CLI table tests + trace provenance tests + release smoke
- not in scope: install/profile read-back, README/manual, data card, pack rename
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `scripts/bsim/workspace.mjs#resolveTarget`; every discovery
  command and the trace gate use the workspace + run rule.
- discovery entry: `openspec/specs/deployment/spec.md`,
  `openspec/specs/run-gates/spec.md`, `docs/design/50-run-state.md`,
  `docs/design/70-feedback-and-traces.md`
- earliest capture layer: CLI table tests and trace fixture tests.
