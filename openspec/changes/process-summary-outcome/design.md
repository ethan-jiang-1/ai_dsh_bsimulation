# Design

## Context

`summaryOf`'s closed branch returns `closedPending` when the phase state is
`pending` or `current`, before it looks at `FINAL.md`. A closed run's final phase
is normally `current` (the process reached it), so a delivered case is reported
as pending. A later failed `check:*` sets the stage blocked but does not change
the fact that FINAL exists.

## Goals / Non-Goals

Goals: the closed summary names the durable outcome — FINAL present means
delivered; no FINAL means pending. Non-goals: changing the phase state, the
exception rendering, or the client dictionary.

## Decisions

1. **Check the artifact first.** If `present('final')`, return `closedDelivered`;
   otherwise `closedPending`. The phase state no longer gates the durable outcome.
2. **Keep the exception separate.** `exceptionOf` still reports a later gate
   failure; the summary and the exception are two facts.
3. **Test the combination and the absence.** Add a closed + FINAL + failed
   `check:trace` case (delivered + exception) and a closed without FINAL case
   (pending).

## Alternatives

- **Patch the phase state to `done`** (lost): the state model is not the summary's
  to change, and a later failure would still need an exception.
- **Infer delivered from the absence of exceptions** (lost): a later check is not
  the delivery outcome.

## Risks / Trade-offs

- A closed run with a corrupt/missing FINAL still reads pending, which is honest.
- No client copy change: `closedDelivered` already exists in both dictionaries.

## Migration Plan

No migration. A summary-only fix.
