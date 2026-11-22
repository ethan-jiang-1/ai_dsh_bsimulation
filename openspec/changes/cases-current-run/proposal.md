# Proposal: cases-current-run

## Why

Opening a case from the Cases page creates a viewer session whose working directory
is the run (`POST /bizsim/session/enter`, `mode: view`), but the Cases page marks the
current run by only two signals: `row.sessionId === props.sessionId` (the run's owner)
or the session header's cwd (the project). A viewer matches neither, so the case it is
showing is rendered as an ordinary row with no `当前` tag
([BUG-222](../../../_backlog/bugs/BUG-222-cases-current-run-missing.md)). The cockpit
spec already says the current run is the one the session is bound to; the reads never
asked the host, which is the only component that can resolve a session's effective
directory.

## 可观察断言

- 入口: the Cases page opened after `openCase` on a linked case (viewer session bound
  to the run), then back to Cases.
- 看到: the opened run's card carries `当前` / `Current` and sits in the current group;
  a project-path-only session marks no run; the owner session still marks its run.
- 反例: drop `currentRun` from the cases response; the named regression
  `a viewer-opened run is marked current` goes red and the card loses its tag.

## What Changes

- `POST /bizsim/cases` accepts an optional `session` and returns `currentRun` — the
  run the session's effective working directory names, resolved by the host's
  `resolveRunForSession` (the same resolver the projection and bind routes use).
- The client sends its session id, keeps the answer in the cases view, and uses it as
  the first source of the current run (owner row and header cwd remain fallbacks).
- `src/client/client.js` is rebuilt; J19 `cases-current-run` is added to
  `probes/e2e/journey.mjs` and run once against the dev GUI.
- 明确不做：no new route, no session binding change, no case-row schema change, no
  client-side guess from agent sessions.

## Capabilities

### New Capabilities

- none: `cockpit` owns the cases home and its current-run rule.

### Modified Capabilities

- `cockpit`: the cases home's current run follows the session's effective bound run.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`,
  `packages/bizsim-pack/src/client/store.mjs`,
  `packages/bizsim-pack/src/client/surfaces/cases.mjs`,
  `packages/bizsim-pack/src/client/client.js` (generated),
  `tests/contracts/cockpit-client.spec.mjs`,
  `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `probes/e2e/journey.mjs`.
- Compatibility: the request field and response field are optional; a client that does
  not send `session` gets the old body (plus nothing new), and an old client ignores
  `currentRun`.
- Acceptance: the client contract case and the host route case red then green; the
  existing cases route/grouping/open cases stay green.

## Decomposition

- source_issue: `BUG-222-cases-current-run-missing`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract — the current marker follows the session's effective
  binding — across the host answer and the client read.
- not_split_because: the host field and the client use of it are one observable
  behavior; half of it marks nothing.
- landing_order: 1/1.

## Change Focus

- primary owner: `src/client/surfaces/cases.mjs` + `src/cockpit/routes.mjs`
- seam: ui
- bounded question: which run is the current one for the session looking at Cases?
- adjacent contracts: the viewer creation (`mode: view`), `resolveRunForSession`, and
  the cases route's listing contract.
- evidence seam: the Cases page in the dev GUI (J19) and the client contract render.
- not in scope: the Cases card content, the viewer lifecycle (BUG-185/223), and the
  projection routes.
- triggered policies: `openspec/specs/cockpit/spec.md` "Scenario: The current run".

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `casesRoute` (host answer) + `cases.mjs` (client use)
- discovery entry: the Cases page
- earliest capture layer: the cases response
