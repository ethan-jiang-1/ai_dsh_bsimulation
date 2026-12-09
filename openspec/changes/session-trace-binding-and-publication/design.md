# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-668 | viewer mark on a child context | read-only open links the run | `session-trace-contract.spec.ts` :: a read-only viewer mark is visible from every Cordis context in the process |
| BUG-669 | session moved after its head | bind accepts the old run | :: attachSession refuses a session whose last working directory is another run |
| BUG-670 | session working in another run | TRACE.md says "this case" | :: traceRun labels a session working in another run as not this run |
| BUG-671 | final turn never closed | trace gate passes | :: an open final turn fails the trace gate instead of passing as completed |
| BUG-672 | torn final zstd frame | whole log unreadable; stale receipt accepted | :: a torn trailing frame keeps the committed frames readable |
| BUG-673 | owner session gone | every relink path refuses | :: a stale recorded owner can be relinked to the live session |
| BUG-674 | session moved after its head | orphan listing omits it | :: orphan listing includes the session that works in the run now |

## Context

- Checked rejected: `R-001` (never edit `vendor/dsh`), `R-020` (a workspace-bound
  session belongs to the single-run rule), `R-030` (runtime validation).
- Owners: `lib/trace.ts` (attach, facts, orphan listing), `lib/session-log.ts`
  (frame scan, summary, tail read), `host/workspace.ts` (viewer mark, bind guard).
- Constraint measured: the repo keeps a bounded-head read for the slow-home cost
  (BUG-335/BUG-346); correctness now needs the *last* commit, so the tail read is
  bounded too and the head remains the fallback when a tail is unreadable.

## Goals / Non-Goals

- Goals: every consumer agrees on the last committed binding; an unreadable tail
  never hides committed evidence; a stale owner never wedges a case.
- Non-Goals: no DSH session-format change, no publish state-machine change, no
  full re-scan of every home.

## Decisions

- **Whole-log read for an explicit bind, bounded tail for candidate listing.**
  A bind is a deliberate act; a listing may scan hundreds of sessions, so it
  reads the last 128 KiB and falls back to the head when the tail is unusable.
- **The owner guard only yields to a verified requester.** An unverifiable owner
  (no log in the configured home) is replaced only when the *requesting* session's
  log exists, so a fake id cannot steal a run.
- **Tail tolerance is the DSH contract.** DSH repairs a torn tail; the summary now
  keeps the complete frames and reports the open-turn state from the last
  `turn/start`.

## Alternatives

- Reading the whole log in the listing: rejected (reintroduces the slow-home cost).
- Refusing every stale owner: rejected (wedges copied cases and pruned homes).
- Treating a torn tail as unreadable: rejected (it hides committed evidence and
  widens the publish receipt check).
- Promote to openspec/rejected/: no (local trace decisions)

## Risks / Trade-offs

- **A corrupt middle frame is now tolerated as a tail** until the scanner stops;
  the committed prefix stays readable and `includeUnreadable` no longer flags it.
- **A stale owner with a verified requester is replaced silently**; the journal
  records the new binding (`session linked:`).
