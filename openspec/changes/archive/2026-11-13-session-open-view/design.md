# Design

## Context

`enterSession` is the host write path behind `/bizsim/session/enter`. It checks
the run's recorded owner and, for `bind`, refuses a different session before
calling `workingDirectory.set`. The client's Cases list opens a run by creating
a new session and POSTing that route; with the owner guard, a linked run now
refuses. The read model needs the working directory to resolve the run, but the
open path does not need to claim it.

## Goals / Non-Goals

- Goal: opening a linked case works, without changing its owner or trace/publish
  provenance.
- Goal: a caller that omits `mode` keeps the bind refusal.
- Non-goal: transferring a run to a new session or adding a force flag.
- Non-goal: a second owner field or a change to the client's session-id bind
  predicate.

## Decisions

1. **One route, two explicit modes.** `enterSession` takes `mode: 'bind' |
   'view'`, defaulting to `bind`. `bind` keeps the owner guard and the refusal;
   `view` skips the owner refusal but never writes `state.session_id` (it never
   did) and still sets the working directory. The route passes the payload mode
   through, so the semantics are visible at the caller, not inferred.
2. **The client chooses from the row it already has.** `cases.mjs` exposes
   `session: 'linked' | 'unlinked'` and the owner id per run. `openSelected`
   passes `item.row.session === 'linked'` to `openCase`, which sends `view` for
   a linked row and `bind` otherwise. No new fetch or host read is needed.
3. **The projection is the read path, not a new route.** The projection for a
   session key already resolves through `resolveRunForSession` with the working
   directory. A view request therefore makes the case readable without a second
   read model.
4. **The auto-link still refuses.** View mode does not attach; the host
   session-link sees the foreign owner and refuses (D122). A view session never
   becomes the driver.

## Alternatives

- **Skip the route for linked rows and open a session on the workspace.**
  Rejected: with more than one run the projection cannot tell which case the
  user clicked.
- **Let `enterSession` bind a linked run to the new session.** Rejected: that is
  the theft D122 removed.
- **A new `/bizsim/session/view` route.** Rejected: the same call with one
  explicit mode is smaller and keeps one owner of the bind seam.
- **A force flag on bind.** Rejected: a read-only need must not become an owner
  override.

## Risks / Trade-offs

- **A view session can still write run files via the Lead.** The mode controls
  ownership, not filesystem permissions. The trace/publish gates still key on
  the recorded owner, so the view session cannot produce a valid publish as the
  driver. A later read-only capability would need a broader policy.
- **A caller can send `view` for an unlinked run.** That sets the directory and
  the normal auto-link may then bind it; this is the same first-binder behavior,
  not an escalation.
- **Mode typos** are a 400 (`mode must be bind|view`), not a silent bind.

## Migration Plan

No data migration. Existing runs keep their owner. The default mode is the old
behavior; only the Cases open path opts into view for a linked row.
