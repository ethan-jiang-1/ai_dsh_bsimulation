# Proposal: run-bundle-predicate

## Why

Two exported `isRunDir`s answer different questions under the same name:

- `host/workspace.mjs` treats any directory carrying `state.json` as a run, so
  `resolveRunForSession`/`enterSession` bind a state-only directory that the
  cockpit then refuses to render ("not a BizSim run bundle");
- `cockpit/projection.mjs` requires `state.json` + `RUN_RECORD.md` (through the
  containment reader), so the page and the host disagree about the same
  directory ([BUG-202](../../../_backlog/bugs/BUG-202-run-bundle-predicate-split.md)).

A project folder with an unrelated `state.json` is also misread as
`legacy-cwd-is-run`. The spec's interference rule (a run bundle is a directory
carrying `state.json`) is a *refusal* concept; the render/bind concept needs both
files. The bug is the missing distinction, not either rule.

## 可观察断言

- 入口: `POST /bizsim/session/enter` on a state-only directory; the Cases page on
  the same directory; `bsim list`.
- 看到: the host reports "not a run bundle", the session is not bound, and the
  cockpit also refuses it; a complete run (both files) binds and renders.
- 反例: restore the host's one-file predicate; `the host and the cockpit agree on
  what a run bundle is` goes red (host true, cockpit false).

## What Changes

- `lib/read.mjs` owns `isRenderableRun(runDir)` (both files, containment-aware).
- `host/workspace.mjs` and `cockpit/projection.mjs` both use it; the host's local
  `isRunDir` duplicate is removed.
- The host fixture helper writes `RUN_RECORD.md` (a real run has both files).
- The refusal rule (`lib/workspace.mjs`/`lib/paths.mjs`: `state.json` at the root
  means "do not write here") keeps its spec-aligned definition and is not the
  binding predicate.
- 明确不做：no change to the G17/G18 readers, no new route, no rewrite of the
  run-protocol refusal definition, no change to readable cases.

## Capabilities

### New Capabilities

- none: the host-boundary requirement owns the binding.

### Modified Capabilities

- `host-boundary`: the binding target is a renderable run bundle; a state-only
  directory is not one.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/read.mjs`,
  `packages/bizsim-pack/src/host/workspace.mjs`,
  `packages/bizsim-pack/src/cockpit/projection.mjs`,
  `tests/lib/host/host-workspace.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: a complete run behaves as before everywhere; a state-only
  directory is no longer bound (the page already refused it); the refusal rule is
  unchanged.
- Acceptance: the named regression red then green; both predicates agree; a
  complete run still binds.

## Decomposition

- source_issue: `BUG-202-run-bundle-predicate-split`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one concept (renderable run bundle) with one owner.
- not_split_because: the two sites must share the predicate; a one-site fix leaves
  the other answer.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/read.mjs` (`isRenderableRun`)
- seam: state
- bounded question: which directory may a session bind, and which may a page render?
- adjacent contracts: the run-protocol refusal rule; the projection's 404; the
  host's legacy-cwd message.
- evidence seam: the host session-enter path and the cockpit projection.
- not in scope: the reading rules (BUG-199..204), the bootstrap write (203), the
  probe/gate attribution (205/206).
- triggered policies: `CHARTER.md` (one concept, one owner)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/read.mjs`
- discovery entry: session enter and the Cases page
- earliest capture layer: the host predicate
