# Design: session-trace-freeze

## Context

`lib/trace.mjs` already derives everything `bsim trace` prints from the session
log: event counts, turns/steps, tool errors, retries, aborted turns, permission
events, team members, the last assistant text, and the last tool error. The log
itself stays in the DSH home by design (`70-feedback-and-traces`: the run stores
pointers and curation, not the raw stream).

What was missing is the moment when the run stops being able to read it. `closed`
is that moment: after it, the run is a deliverable and the home is somebody's
local state.

## Goals / Non-Goals

- Goal: a closed run can still answer "what happened" to the depth of the
  projection, after its home is gone.
- Goal: the answer is labelled as a recording — time and source — so nobody
  mistakes it for a re-read.
- Non-goal: replacing the raw log, replaying events, or changing the trace gate.

## Decisions

**Freeze at `closed`, in the writer that already owns the transition.**
`advance --to closed` is the single place a run becomes a deliverable, and `bsim`
is the only state writer. The freeze is best-effort: a home that has already been
cleared must not turn a legitimate close into a failure.

**One file, `logs/session-summary.json`, with `schema`, `frozen_at`, `source`,
`summary`.** `schema` because this is a persisted record; `frozen_at` and `source`
because that is the whole difference between evidence and a plausible story.

**The live log wins.** The fallback is only consulted when `traceFacts` returns no
summary. There is no merging, so there is no question of which number is current.

**The trace gate is unchanged.** `check --gate trace` proves a session link
resolves and is bound to this run; a frozen summary cannot satisfy that, and
letting it would make the gate unable to go red.

## Alternatives

- **Copy the raw log into the run**: it would be the most complete, and it puts a
  private, possibly large stream into the user's project. The design forbids it.
- **Keep only the pointer (status quo)**: zero cost, and it makes "delivered runs
  stay auditable" a claim the product cannot honour.
- **Summarize on demand, at read time**: there is nothing to read after the home
  is gone; the summary has to be taken while the evidence exists.

## Risks / Trade-offs

- [A frozen record goes stale against a later re-read] → it is only written at
  close, when the log is final for that run; a reopen does not rewrite it.
- [A summary exists but the log later comes back] → the live log wins, so the
  stale copy is never preferred.
- [A close with no readable log writes nothing] → accepted and specified: no
  cry-wolf file, and the run behaves as it does today.

## Migration Plan

Additive. Existing runs have no summary and keep the current behavior. No schema
version bump: the file is new, and `readTraceSummary` ignores an unknown `schema`.
