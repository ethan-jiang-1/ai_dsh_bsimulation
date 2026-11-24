# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-274` | a note contains `basis_digest=` while `--digest` carries another value | the authorize gate reads the note | `tests/lib/run/human-control.e2e.mjs :: a note cannot shadow the recorded basis_digest` |

## Context

`noteText = [note, ...facts].join('; ')` put user text first; `decisionNoteValue` takes the first match.

## Goals / Non-Goals

- Goals: the machine fact precedes the note; the reader stays unchanged.
- Non-Goals: the note format, historical rows, the reader's regex.

## Decisions

- Ordering is the fix: facts first, note last. The reader's first-match rule then returns the fact, and a historical row that already has a shadow keeps its previous meaning (first match), which is explainable.

## Alternatives

- Rejecting a note that contains a reserved key: rejected — it breaks a legitimate note that mentions a digest in prose.
- Rejecting duplicate keys in the reader: rejected — historical rows would become unreadable.

## Risks / Trade-offs

- A note that legitimately starts with `basis_digest=` now reads as a second token; the gate uses the first (the fact).

## Migration Plan

- None.
