# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-211 | one presented file's case is read-only | the rest of the event gets no receipt | `tests/lib/host/host-receipt.spec.mjs` :: `a read-only case in a batch does not cost the other cases their receipt` |
| BUG-213 | a shipped reference file is missing from the drift list | a stale copy reads as current | `tests/lib/run/run.spec.mjs` :: `the drift check covers every reference file the pack ships` |

## Context

Both consumers iterate a set whose size is data, not code: the presented files in
an event, and the reference files in the pack's scaffold. Each loop had one
unguarded edge (an exception, a hand list).

## Goals / Non-Goals

Goals: one item's failure is isolated and reported; the item set is derived.

Non-goals: changing the receipt schema, the publish gate, or the legacy skip rule.

## Decisions

1. **Isolate, report, continue.** `recordPresentEvent` catches per append, keeps
   the successful rows in order, and calls an optional `onSkip`; the listener
   passes a logger-backed reporter so `doctor`-style visibility survives. No
   side-channel property on the function.
2. **Derive the list at call time.** `referenceFiles(root = packRoot())` reads the
   scaffold directory, so a new reference file is compared the day it ships and a
   fixture can pass its own root in a test.
3. **Keep the legacy skip.** A run without `reference/PHASES.md` still skips the
   reference loop entirely (it never had those files).

## Alternatives

- **Return `{written, skipped}`** (lost): breaks the array contract every caller
  and test already uses for no gain.
- **Hard-code COMMUNICATION.md into the list** (lost): that is the bug's shape;
  the next file would be missed again.
- **Throw on the first skip from the listener** (lost): the contract is "never
  throw into the session".

## Risks / Trade-offs

- A skipped receipt is only in the log, not in the case; `publish` still falls
  back to the session log, and the log line names the path and error.
- Deriving the list means a scaffold file that is intentionally not compared would
  need an explicit exclusion; none exists today.

## Migration Plan

No migration.
