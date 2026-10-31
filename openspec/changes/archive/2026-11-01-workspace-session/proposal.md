# Proposal: workspace-session

## Why

Runs now live inside a workspace, but a session opened on that workspace has its
working directory at the workspace root, so the run's `AGENTS.md` is not the
instruction source and the host half still treats "the session directory" as the
case. The P0 probe proved the mechanism: `ctx.agents.get(sessionId)` plus
`workingDirectory.set(agent, runDir)` inside `agent/created` moves the session
onto its run before the first request, and DSH itself queues the change notice.

## What Changes

- A host route binds a created session to a run: `POST /bizsim/session/<id>/enter`
  with `{ run }`, validated against the workspace that contains it.
- The host half resolves a session's run from the binding (falling back to a
  legacy session whose cwd is a run, and to the single run in the workspace).
- The cockpit projection takes the bound run instead of `session.cwd`.
- 明确不做：no client UI change (workspace-entry), no new state file, no
  second manifest.

## Capabilities

### New Capabilities

- none: `host-boundary` owns the host half; `cockpit` owns what the projection
  is asked for.

### Modified Capabilities

- `host-boundary`: the host half resolves the run from the session binding and
  keeps the public-service read.
- `cockpit`: the projection is requested for the bound run.

## Impact

- Owner files: `src/index.js`, `src/host/session-link.mjs`,
  `src/cockpit/routes.mjs`, `src/cockpit/new-case.mjs` (read path).
- Compatibility: a session whose cwd is itself a run keeps working.
- Acceptance: the P0 probe assertions, host unit tests, `pnpm verify`.

## Decomposition

- source_issue: `2026-11-01-workspace-session`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: binding plus host resolution is two host-boundary requirements
  and one cockpit requirement (3 A/M); the entry UI is a separate three-requirement
  landing and must follow the binding.
- not_split_because: the UI can only list and open runs once the host resolves
  them; splitting would ship a surface with nothing behind it.
- landing_order: `workspace-session` -> `workspace-entry`

## Change Focus

- primary owner: `src/index.js` (host half) and `src/cockpit/routes.mjs`
- seam: state
- bounded question: which run does a session on this workspace belong to
- adjacent contracts: placement/creation (done), entry (next)
- evidence seam: P0 probe rerun plus host unit tests
- not in scope: cockpit copy, onboarding, archive
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/host-boundary/spec.md` + one `cockpit` delta
- discovery entry: `POST /bizsim/session/<id>/enter`, host half reads
- earliest capture layer: the session-enter intent table
