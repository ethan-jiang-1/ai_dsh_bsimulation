# Design

## Context

`joinCases` emits one row per run, but the Cases surface uses the workspace id as
the React key and the busy id, so two runs in one workspace collide. `current`
compares the run path to the session cwd (the project workspace), so it never
matches. The Process surface returns the `not_ready` box before rendering the
detail it fetched. The store keeps only `{code,status}` on failure and re-arms
the poll unconditionally when an in-flight response lands after unsubscribe.

## Goals / Non-Goals

Goals: one per-run identity for list/busy/current, a Process render that agrees
with the fetched detail, a refusal that names its paths, and a poll that stops
with the last subscriber. Non-goals: host projection changes, a new store, a
different interval, or new copy.

## Decisions

1. **Run path is the identity.** Use `row.path` for the React key and the busy
   token; the workspace id stays the open target. `current` compares the run
   path to the session's effective run (the bound run, or the working directory
   when it already points at a run), never the project cwd.
2. **Readiness is a banner, not a replacement.** When the process detail is
   available, render it; put the readiness label above it. The not-ready branch
   still avoids a misleading “done” document by showing the readiness banner and
   the rail, not a blank.
3. **Failure keeps the renderable body.** `load` copies `workspace` (and any
   future renderable field) into `failure`; `RunSetState` reads it and names both
   directories. A no-run refusal keeps its current shape.
4. **Polling is subscription-scoped.** `schedule` returns without arming when
   `started` is false or `listeners` is empty; a late `load` response updates the
   cache only. Subscribing sets `started` and loads again, which resumes polling.

## Alternatives

- **Workspace id + run path as a compound key** (lost): it still makes the busy
  and current checks ambiguous; the run path is already unique.
- **Skip the detail fetch when not_ready** (lost): it would hide the phase rail
  and checks the host can answer, and the bug is the mismatch between fetch and
  render.
- **Clear the whole store on unsubscribe** (lost): it throws away data a new
  subscriber can reuse; only the timer must stop.
- **A retry/backoff policy** (lost): out of scope; the existing focus refresh
  covers recovery.

## Risks / Trade-offs

- A run path can change after a move; the list key follows the row the host
  returned, which is the correct identity for that render.
- Keeping the Process rail for a not-ready run means the readiness banner must be
  prominent so it is not read as a finished document.
- The store's failure shape is shared by no-run and run-set; only `workspace` is
  added, so existing branches are unchanged.

## Migration Plan

No data migration. The generated `client.js` is rebuilt; no route or state shape
changes.
