# Design

## Context

`readiness` treats `brief === null` as `missing:brief` and writes the fixed why
"assessment/DECISION.json is not written". `briefStatus` catches a JSON parse
error and passes `brief: null`, losing the error. The Brief's not_ready branch
only reads `missing[]`, so the user sees a missing-file instruction for a file
that exists but is corrupt.

## Goals / Non-Goals

Goals: carry the read/parse failure into readiness and render it as unreadable;
keep absent, legacy, field-invalid, and non-500 behavior unchanged.
Non-goals: a new readiness state, an HTTP error, or a brief-schema change.

## Decisions

1. **Add a `briefError` input to `readiness`.** When present, return `not_ready`
   with `completeness: unreadable:brief`, a `why` naming the parse failure, and
   `next_action: repair the file`; the projection's `errors[]` keeps the raw
   message.
2. **`briefStatus` passes the caught message.** No other caller changes; the
   absent path still supplies `brief: null` with no error.
3. **One exported `briefNotReady` for both documents.** It selects the unreadable
   branch only when a `brief` missing entry's `why` names a read/parse failure;
   otherwise it renders the existing `missing` copy. This deletes the duplicate
   markup in `Brief` and `DecisionView`.
4. **Bilingual copy.** `brief.unreadable` and `brief.unreadableHint` ship in zh
   and en; the raw `why` is shown as a note, not a replacement.

## Alternatives

- **Sniff the JSON in the client** (lost): the host already knows the error; a
  second parser would be a second fact and could disagree.
- **Return a 500 for a corrupt brief** (lost): the spec requires a degraded shape
  with `brief: null` and `errors[]`.
- **Add a new `readiness.state`** (lost): `not_ready` is the state; completeness
  and `why` carry the cause.

## Risks / Trade-offs

- A field-level invalid brief still uses the field path; the unreadable branch is
  only reached from a caught read/parse error.
- The client test uses the fake React tree; the real page J8 remains a controlled
  observation, not a gate.

## Migration Plan

No migration. A truncated file now shows a repair instruction; a missing file is
unchanged.
