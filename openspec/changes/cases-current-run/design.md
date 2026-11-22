# Design

## Context

Two components know a run is bound to a session. The host resolves it:
`resolveRunForSession(session, { workingDirectory })` reads the effective working
directory (or a single-run workspace) and is already used by the projection and bind
routes. The client does not: `Cases` only had the run owner's session id from the row
and the session header cwd from the store, and a viewer has neither.

`POST /bizsim/cases` was the natural carrier: the page already posts the paths it
reads, and the response is a snapshot of exactly those rows.

## Goals / Non-Goals

- Goal: the Cases page marks the run its session is actually bound to, including a
  viewer session.
- Non-goal: a new route, a client-side session scan, a change to how a viewer is
  created or retired, or a change to the row shape.

## Decisions

1. **The host answers, the client displays.** The run binding lives in the host
   (`workingDirectory` service); letting the client infer it from `sessions.list`
   would duplicate the resolver and drift from `bindRoute`.
2. **Optional request field, optional response field.** `session` is optional and
   `currentRun` is only present when the host resolved one. A request without it
   returns the old body; an old client ignores the new field. No version bump.
3. **The resolved value wins, the old sources remain.** `cases.mjs` uses
   `view.currentRun` first, then the owner-row match, then the header cwd. A session
   with no case, a dead session, or a run outside the listed paths simply marks
   nothing — the same visible result as today.
4. **A refetch on session change.** `useCases` includes the session id in its
   effect keys, so switching sessions (or opening a viewer) re-asks the host instead
   of showing a stale marker.

## Alternatives

- **Mark by matching the run's `sessionId` to the viewer id.** Never true: the row
  holds the owner id, and a viewer deliberately is not the owner.
- **Client scans `sessions.list` for a session whose working directory is a run.**
  The client has no working-directory view, only header cwd — the same dead end.
- **Add a `/bizsim/current` route.** A second round trip for a field the cases
  request can carry.

## Risks / Trade-offs

- The host resolver returns an error (multiple runs without a binding) for a
  project-only session; the route reports no `currentRun` and nothing is marked. That
  is the spec's "the project workspace path alone does not mark another run current".
- The cases request now names a session id; it is the caller's own id and is not
  persisted or logged.
- J19 needs a live dev GUI. If it cannot boot, the change records the observation as
  not run and relies on the contract test (never a claimed run).

## Migration Plan

none: the field is additive.

## Open Questions

none.
