> **Archive status: amended by `2026-11-13-session-open-view`** — opening a linked case is a read-only `mode: view`, not a bind. The owner guard, idempotent repeat, and auto-link refusal stand.

# Proposal: session-binding-ownership

## Why

A run records its creating session in `state.session_id` (D119), but every
binding path overwrites it: host auto-link resolves a single run in the
workspace and calls `attachSession`; `POST /bizsim/session/enter` never reads the
run's owner; `bsim session` calls the same writer. A second session on the same
project workspace can therefore steal a run from the session that created it.
Observed defect:
[`BUG-022-session-binding-steals-run`](../../../../_backlog/_archive/bugs/BUG-022-session-binding-steals-run.md)
(P1). The cockpit spec says a run created by another session SHALL NOT be bound.

## What Changes

- `attachSession` refuses to change `state.session_id` from one session to a
  different one; the same id stays idempotent.
- `enterSession` reads the run's existing owner and returns a readable error
  before calling `workingDirectory.set` when another session owns it.
- Host auto-link on `session/created` / `session/event` refuses before the writer,
  logs a refusal warning, settles the session (retrying cannot change the owner),
  and leaves the run's owner unchanged.
- Tests cover host auto-link, the route, the CLI writer, and the same-session
  idempotent path.
- 明确不做：re-binding a run to a new session (there is no supported workflow);
  clearing `session_id`; changing the H0 creation order or the client bind
  predicate; a new state field.

## Capabilities

### New Capabilities

- none: `cockpit` owns the bind route and `run-protocol` owns `session_id`.

### Modified Capabilities

- `cockpit`: `The client binds the run created by its session` also requires the
  host route and auto-link to refuse a run owned by another session.

## Impact

- Owner files: `src/lib/trace.mjs` (`attachSession`),
  `src/host/workspace.mjs` (`enterSession`), `src/host/session-link.mjs`
  (refusal handling), `tests/lib/host/host-session-link.test.mjs`,
  `tests/lib/host/host-workspace.test.mjs`, `tests/cli/surface.test.mjs`.
- Compatibility: an unbound run can still be bound by the first session; the
  same session can repeat the bind. A run already linked to another session now
  fails instead of silently changing its trace/publish provenance. There is no
  migration; a user who needs a different driver creates a new case.
- Acceptance: targeted tests + `pnpm test` / `pnpm verify:fast`; the owner
  remains unchanged in all three refusal paths.

## Decomposition

- source_issue: `BUG-022-session-binding-steals-run`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one ownership rule across the writer, route, and auto-link.
- not_split_because: fixing only the route leaves the host auto-link and CLI
  writer able to steal; they all call the same guard.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-protocol` (session_id ownership) + `cockpit` (bind route)
- seam: protocol
- bounded question: Who may change a run's recorded driver session?
- adjacent contracts: D119 creating-session binding; host session-link; the
  client bind predicate; trace/publish provenance.
- evidence seam: host-session-link fixture + `enterSession` unit + CLI writer.
- not in scope: re-binding/clearing; session migration; changing which session
  creates the case.
- triggered policies: none

## Approval

- approver: human:bowhead
- date: 2026-11-13
- decision: approved
- conditions: fix the ownership guard on all binding paths; no new state field;
  no change to the H0 creation order; preserve the same-session idempotent bind.
- decision_id: D122

## Routing

- class: protected
- single home: `state.session_id` in the run bundle
- discovery entry: `bsim session`, `/bizsim/session/enter`, host session-link
- earliest capture layer: the session bind writer
