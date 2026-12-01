# Proposal: launcher-workspace-registration

## Why

`tools/dev/gui.sh --json` and `runtime/gui.state` reported
`workspace: <repo>/runtime/default-bsim-workspace`, but the host's registry held only
`<Documents>/deepseek-harness/default-workspace` and
`<Documents>/deepseek-harness/default-bsim-workspace`. A case created under the reported
path succeeded on disk and never appeared in the Cases view — the page footed it as
`另有工作区不是案件: 1` — while a case from a different workspace with the same
basename did appear, so the operator could not even tell which directory they were
looking at.

Mechanism: `bootstrapDefaultWorkspace` returned `not-empty` before it read
`configuredStartupWorkspace`, so `BSIM_WORKSPACE` — the value the launcher passes on
every start and reports as fact — only had an effect on a home with no registry and no
sessions. The conformance target is the host-boundary requirement that names
`BSIM_WORKSPACE` first in the workspace chain.

## 可观察断言

- 入口: `bash tools/dev/gui.sh --json` followed by the BizSim tab's Cases page
- 看到: the reported workspace is registered by the host, so a case created there is
  listed; the user's own default workspace is unchanged
- 反例: remove the explicit-launch branch in `bootstrapDefaultWorkspace`; the regression
  `tests/lib/host/host-default-workspace.spec.mjs :: bootstrap registers an explicit
  BSIM_WORKSPACE on a populated home without re-defaulting` must go red

## What Changes

- On a home that already has history, an explicit `BSIM_WORKSPACE` is registered
  (never re-defaulted); a second start reports `already-registered` instead of adding a
  duplicate.
- 明确不做: no change to `setup.json` precedence, no new launcher flag, no UI switch —
  this repairs the delivery of a value the launcher already declared.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: conforms to
  `platform/host-boundary::The host half bootstraps a configurable default workspace`
  (`skip_specs: true`, `x-conforms-to` recorded)

## Impact

- Owner files: the host bootstrap and its spec (implementation landed in commit
  `1b6c25a5`; this change lands the record and evidence)
- Compatibility: none — no state schema, no artifact, no CLI flag
- Acceptance: a launcher-reported workspace is registered; the user's default and the
  fresh-home bootstrap are untouched

## Decomposition

- source_issue: `BUG-332-gui-workspace-ignored-on-nonempty-home`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — a launch workspace that is reported must be delivered
- not_split_because: the reported value, the registry, and the case visibility are one
  chain from launcher to page; BUG-331 is the same launcher contract on the permission
  mode and stays its own card (its owner is the wrapper, not the host bootstrap)
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/default-workspace.mjs`
- seam: config
- bounded question: does the host register the workspace its launcher reports on a home
  that already has history?
- adjacent contracts: `tools/dev/gui.sh` records the request; the Cases view renders only
  registered workspaces (`cockpit/cases.mjs` `joinCases`)
- evidence seam: the bootstrap reader over a populated fake registry
- not in scope: the permission-mode claim (BUG-331) and vendor behavior in
  `vendor/dsh` (recorded as a host gap)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/default-workspace.mjs`
- discovery entry: `bash tools/dev/gui.sh --json`, then the Cases page
- earliest capture layer: in-process bootstrap over a fake registry
