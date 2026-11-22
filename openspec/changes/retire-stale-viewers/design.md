# Design

## Context

DSH's `createInWorkspace` reuses the first session where `summary.blank &&
summary.cwd === workspace.path && workspace.sessionIds.includes(id)` and the id is
not archived. `summary.cwd` is the immutable `header.cwd`, so a viewer whose header
cwd is the project still matches after its effective working directory moves to the
case. Reuse goes through `sessions.create({ workspaceId, sessionId })`; the Host
reuses it only while no `turn/start` exists, and reuse itself never appends one, so
the viewer stays reusable forever.

`case-view-transient` stopped *new* viewers from joining the workspace. A viewer
created before that change keeps its membership slot, so DSH keeps selecting it. The
fixture workspace has exactly one: `session-6243c8a1…`, created 19:08, five minutes
before the fix landed at 19:12.

## Goals / Non-Goals

Goal: a blank session that carries only a read-only view binding must not survive as
a reusable workspace blank, while the run owner's blank draft stays reusable and the
case stays readable. Non-goals: change DSH's blank predicate, delete a log, retire
owner drafts, touch `state.session_id`, or add a second write route.

## Decisions

1. **Select candidates on the client, verify and retire on the host.** The client
   already holds the list snapshot DSH's reuse predicate reads; filtering
   `blank && cwd === workspace.path && sessionIds.includes(id) && !archived` there
   yields exactly the set DSH could reuse. The host is the only side that can read
   the run's `state.session_id`, so it owns the owner guard and the archive call.
   A host-only scan would have to observe every cold log in the workspace on each
   open; a client-only archive could retire the owner's blank draft.

2. **Retire only on a `mode: view` open.** A bind claims the run for the requesting
   session; the same flow creates the owner's blank draft, which must remain
   reusable. Only the read-only path creates a disposable reader.

3. **Archive; do not delete or detach.** DSH exposes no detach; `archiveSession`
   removes the id from the reuse predicate (`archivedSessionIds`) and keeps the log.
   Every retire target is blank by the guard below, so no user content is hidden.

4. **The host re-checks the binding from the log.** A candidate is retired only
   when: it is a member of the requested workspace; its header cwd is the workspace;
   its log has no `turn/start` and no `user/message` whose `source.kind` is `user`
   (the working-directory notice has its own source kind); and its last
   `working-directory/change` is the requested run. A legacy session whose header
   cwd is the run has no such change and is left to the resolver's legacy refusal.

5. **Best-effort, after the binding.** `enterSession` sets the working directory
   first, then retires. A failed archive or an unavailable registry/sessionQuery is
   reported in `retired`/skipped but never turns a readable view into an error.

6. **Carry candidates in the existing enter request.** `POST /bizsim/session/enter`
   gains an optional bounded `candidates` array (at most 50 ids). No new route, no
   new auth surface, and non-Cases callers keep their current body.

## Alternatives

- **Host scans all workspace members** (lost): observing every cold log on each view
  open is unbounded work for a cleanup; the client list is the exact reuse set and
  costs nothing extra.
- **Client archives directly** (lost): it cannot distinguish the owner's blank draft
  (a run whose `state.session_id` is the session) from a view binding, so it would
  retire the draft and detach the run from its intended owner.
- **Fix the DSH reuse predicate** (lost): `vendor/dsh` is read-only and the upstream
  issue is not fixed; the pack must repair existing workspaces now.
- **Delete the stale log or detach the session** (lost): deletion loses history and
  there is no detach API.
- **Archive the viewer when it is created** (lost): `archiveSession` clears the main
  view when the session is current; the case would close.
- **Synthetic `turn/start`** (lost): it would forge history and desync the turn
  counter, and it would also make the viewer non-blank for unrelated consumers.

## Risks / Trade-offs

- A blank view session that a user is deliberately holding (no message, no turn) can
  be archived by a later view open. The guard excludes user-authored messages and
  turns; a read-only viewer with no content is disposable by definition.
- The client candidate list can be stale; the host re-verifies and a missed candidate
  is retried on the next view open. A candidate missing from the client list is not
  retired, but it also is not in DSH's reuse set for this client.
- Archived sessions keep their workspace slot, so an unarchive restores a blank
  viewer. It is hidden from the session tree and a later view open retires it again.
- The server-side archive is a workspace-registry write; a second browser tab
  holding the same blank viewer sees it disappear from the tree. It had no content.

## Migration Plan

Forward-only. No stored state is rewritten: the retirement only adds ids to
`archivedSessionIds`. Existing viewers are retired lazily the next time their case
is opened from Cases; no startup scan and no bulk migration.
