# Proposal: cockpit-client-state

## Why

Four client-state defects share the cockpit's per-run identity and lifecycle:

- [`BUG-053`](../../../_backlog/bugs/BUG-053-cases-key-busy-current.md): two runs in one workspace share a React key and a busy id; `current` compares a run path with the project cwd.
- [`BUG-060`](../../../_backlog/bugs/BUG-060-process-not-ready-hides-detail.md): Process early-returns a `not_ready` box after it already fetched the phase rail and checks.
- [`BUG-064`](../../../_backlog/bugs/BUG-064-run-set-refusal-loses-parent.md): the store drops `failure.workspace`, so a run-set refusal names no directory.
- [`BUG-066`](../../../_backlog/bugs/BUG-066-store-poll-after-unsubscribe.md): an in-flight projection response re-arms polling after the last subscriber left.

They are one seam: the client's per-run key, status, and poll lifecycle. Fixing them
separately would touch the same two modules four times and leave the state model
inconsistent.

## 可观察断言

- 入口: the Cases tab with two runs in one workspace, the Process tab on a fresh not-ready run, a session opened on a run set, and a Cases session after switching away.
- 看到: two distinct cards with only the opened one busy and the bound run marked current; the not-ready Process shows the fetched phase rail and checks; the run-set panel names both the case directory and its parent; no fetch is armed after the last subscriber leaves.
- 反例: restore `key: workspaceId`, the not-ready early return, `failure = {code,status}` without `workspace`, or the unconditional `schedule(key)`; the four named contract tests go red.

## What Changes

- Cases keys, busy state, and current-row detection use the run path (or the session's bound run), not the workspace id/cwd.
- Process renders the readiness state as a banner and keeps the fetched phase rail/gates; `useProcess` and the render branch agree.
- The store keeps the refusal's renderable fields (`workspace`) and RunSetState names the parent and the run-set directory.
- `schedule`/`load` check `started` and `listeners`; a late response updates only the cache and never re-arms polling; a new subscription resumes it.
- 明确不做：host route changes, a new store, changing the 2 s interval, changing focus/visibility refresh, new copy keys beyond the existing dictionaries.

## Capabilities

### New Capabilities

- none: `cockpit` owns the client store and the four surfaces.

### Modified Capabilities

- `cockpit`: the Cases list, Process render, run-set refusal, and poll lifecycle.

## Impact

- Owner files: `src/client/surfaces/cases.mjs`, `src/client/surfaces/process.mjs`, `src/client/store.mjs`, `src/client/helpers.mjs` (RunSetState), `src/client/client.js` (generated), `tests/contracts/cockpit-client.spec.mjs`.
- Compatibility: no route/state/file change; focus/visibility refresh and the poll interval stay.
- Acceptance: four red-first contract tests, `pnpm test`, `pnpm test:coverage:client`, and `pnpm backlog:prove-red` for each carried bug.

## Decomposition

- source_issue: `BUG-053-cases-key-busy-current`
- change_count: 1
- this_change: none
- carried_issues: `BUG-060-process-not-ready-hides-detail`, `BUG-064-run-set-refusal-loses-parent`, `BUG-066-store-poll-after-unsubscribe`
- why_this_many: one client-state seam; one change keeps the identity, status, and poll rules coherent.
- not_split_because: splitting by file (cases/process/store) would create four carriers for one state model and four reviews of the same seam.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `cockpit` client store/surfaces
- seam: ui
- bounded question: How does the client identify, render, and retire per-run state?
- adjacent contracts: host projection/failure body, session binding, Cases open.
- evidence seam: the client contract suite with the fake hooks runtime.
- not in scope: host routes, new state, polling cadence.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/client/store.mjs` for key/failure/poll; the surfaces consume it
- discovery entry: the Cases and Process tabs
- earliest capture layer: client contract tests
