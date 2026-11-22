# Proposal: case-view-transient

## Why

Opening a case from the Cases page creates a new session and binds it with
`mode: view`, but the session is attached to the project workspace and stays
`blank` until a turn starts. DSH's “New session” reuses a blank member of
`workspace.sessionIds`, so it selects that view session and the cockpit still
shows the old case; the no-case state is unreachable
([BUG-185](../../../_backlog/bugs/BUG-185-new-session-inherits-case.md), J12).

## 可观察断言

- 入口: the Cases page open action; the main view; the right-sidebar Cockpit.
- 看到: opening case-rich creates a session on the project cwd that is not a member
  of the workspace session list; the case is readable; clicking New session
  creates/selects a different session whose projection is 404 `no-run`.
- 反例: create the viewer with `workspaceId`; the new-session guard goes red
  (`workspaceId` present) and J12 can reuse the blank viewer.

## What Changes

- `openCase` creates a Cases-page viewer with `sessions.create({ cwd: workspacePath,
  agentPreset: 'lead' })`, not `{ workspaceId }`; the viewer is opened by id and
  bound with `enterSession` `mode: view`.
- `cases.mjs` passes `workspacePath` from the workspace row.
- Add the permanent client regression; rebuild `client.js`; update the suite
  census and the cockpit spec requirement.
- 明确不做：no host route change, no ownership/`state.session_id` change, no
  vendor edit, no synthetic turn, no session archive.

## Capabilities

### New Capabilities

- none: `cockpit` owns the Cases open behavior.

### Modified Capabilities

- `cockpit`: a Cases-page viewer is a transient session, not a workspace blank.

## Impact

- Owner files: `packages/bizsim-pack/src/client/actions.mjs`,
  `packages/bizsim-pack/src/client/surfaces/cases.mjs`,
  `packages/bizsim-pack/src/client/client.js`,
  `tests/contracts/cockpit-client.spec.mjs`,
  `checks/test/suite-census.json`, `docs/spec-trace.md`,
  `openspec/specs/cockpit/spec.md`.
- Compatibility: explicit bind still reads its run; `mode: view` still reads a
  foreign case; legacy cwd-is-run still refuses; a project workspace with multiple
  runs still returns 404 `no-run` for an unbound session.
- Acceptance: the new-session guard red before the fix, green after; `prove-red`;
  J12 controlled observation if the dev GUI is available, otherwise recorded as
  deferred.

## Decomposition

- source_issue: `BUG-185-new-session-inherits-case`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one client entry decision: whether the Cases viewer is a workspace
  member; the reuse bug is a consequence.
- not_split_because: the session creation and the Cases surface pass-through are
  one flow; splitting them leaves a half-fix.
- landing_order: 1/1.

## Change Focus

- primary owner: the Cases-page open flow and its session creation
- seam: ui
- bounded question: is the case viewer a workspace member or a transient viewer?
- adjacent contracts: `enterSession` view, workspace session reuse, no-case
  projection.
- evidence seam: the client `openCase` session-create options; the Cases surface
  pass-through; DSH's `createInWorkspace` predicate.
- not in scope: DSH blank semantics, session ownership, archive, or a new tab.
- triggered policies: none: the cockpit contract is the change; no cross-cutting
  policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openCase`'s session-create options
- discovery entry: the Cases page open action
- earliest capture layer: the client session-create call
