# Design

## Context

Two readers ask "which sessions are the children of this Lead?":

- `listChildSubagents` (`session-log.mjs`) feeds the cockpit process projection and the
  `state.subagents` merge.
- `childSessionsForRun` (`trace.mjs`) feeds `traceFacts`/`bsim trace`, `check --gate trace`
  and the PEV validator check.

Before this change both bounded work by *reading every candidate cheaply*: BUG-335 reduced
a candidate log to its head, but the candidate set was still `$DSH_HOME/sessions` whenever
the parent directory was not found. `findWorkspaceSessions` did the same for the trace
reader even when the parent *was* found.

The plane is deterministic software: session logs are external read-only inputs under
`$DSH_HOME`; the pack never writes them. No model-visible surface changes.

## Goals / Non-Goals

Goals:

- make a child discovery's cost a function of the case (parent log + its children);
- keep the legacy shape working: a parent log without a catalog still discovers the
  children in its bucket;
- never silently drop a child a modern parent declared.

Non-goals:

- changing DSH's session-store layout or supported generations;
- turning `state.subagents` into an authority (it is display-only and no writer fills it);
- changing `bsim trace --orphans`, which is deliberately a whole-workspace diagnostic;
- gate pass/fail rules.

## Decisions

1. **The parent's `subagent/catalog` events are the candidate set.** DSH appends one per
   local child (`establishCatalogChild`, called from the subagent manager's local creation
   path). Content: `childId`, `childCreatedAt`, `mode`, `label`. A catalogued child is
   resolved by id through `findSessionDir`, so a child whose session landed in another
   bucket (a subagent started with an explicit `cwd`) is still found; the child's own
   header is then verified (`origin: subagent`, `parentSession` equals the Lead).
2. **No catalog means a legacy log → the parent's bucket is the fallback.** This keeps
   pre-catalog sessions discoverable and keeps every existing gate fixture (whose hand
   written parent logs carry no catalog) green. It is bucket-bounded, never home-bounded.
3. **An absent parent discovers nothing.** The home is not this case's history. The
   projection keeps its frozen summary (`## A closed run keeps a frozen trace summary`)
   and the cockpit keeps `state.subagents` marked `available: false`; the home-wide scan
   is deleted rather than capped.
4. **`childSessionsForRun` keeps the gate's historical scope.** The catalog makes the
   child real; the scope comes from the same two checks `findWorkspaceSessions` applied —
   the header `cwd` must be this run or its workspace, and a workspace child whose
   `working-directory` change names another run is not counted (a child inherits its
   parent's header cwd, so the working-directory event is the only proof of where it
   actually ran). The body read still produces `unavailable` for a readable header with
   an unreadable body.
5. **External catalog entries are skipped** (`mode: 'external'`): they have no local
   session to verify, and the old header scan could never have found them either. A
   catalog whose entries are *all* external still counts as a catalog, so it does not
   fall back to the bucket: the parent declared its children, and none of them has a
   local session.

## Alternatives

- **Cap candidates by mtime (most recent N).** Rejected: still stats the whole home, and
  hard-caps a legitimate child out of the listing — the silent loss this card exists to
  avoid. It also makes the answer depend on wall-clock order rather than the parent's
  record.
- **Only scan the parent's bucket (no catalog).** Rejected: cheaper to implement but still
  linear in the project's own session history (a busy workspace bucket held ~2,000
  sessions in the measured home), and it misses a child started with an explicit `cwd`.
- **Keep the whole-home fallback and accept the cost.** Rejected: on the foreign-id
  trigger it cannot match by construction, and it is the measured seconds-to-minutes cost.
- **Discover from `state.subagents`.** Rejected: no writer fills it; it is a legacy
  display fallback, and promoting it would create a second authority for child identity.

## Risks / Trade-offs

- **Legacy logs without catalogs keep the bucket cost.** Accepted: bounded by one bucket,
  and only for sessions created before the catalog event existed.
- **Crash window and mixed generation.** The catalog is appended after the child is
  materialized/submitted; a parent that dies between creation and append leaves an
  uncatalogued child. The same loss applies to a parent that delegated before DSH emitted
  catalogs and later children have them: if the log has *no* catalog at all the bucket
  fallback still finds its children, but as soon as one catalog exists the older
  uncatalogued children are missed. That is a partial-truth of the read, recorded here
  rather than hidden; the children's own logs still exist and their ids are in the
  parent's tool calls.
- **Gate scope.** `check --gate trace` still requires children to share the run workspace;
  a catalogued child that ran elsewhere is not counted, exactly as before. The difference
  is where candidates come from, not which children are accepted.
- **Parent-log read.** The cockpit process projection now reads the parent log instead of
  up to N sibling heads. For a case-sized log this is a few tens of milliseconds; for a
  bucket with thousands of sessions it is a large win.

## Migration Plan

none: no run, state, or profile layout moves. The new rule applies on the next projection;
no case needs a re-link or a re-freeze.

## Open Questions

none.
