# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-253` | the ledger's `SRC-1` sha256 drifts from `state.bp_sha256`, its kind becomes `url`, or the BP is renumbered to `SRC-2` | the sources gate passes; the provenance chain is broken but nothing compares it to the frozen BP | `tests/lib/gates/sources.spec.mjs :: SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate` |
| `BUG-256` | `BASIS.md ## Sources` writes `nonsense_kind`, `ready_maybe`, or `secret` while `sources.json` stays legal | the Markdown view is only checked for non-empty cells, so the human-readable ledger can claim values the contract forbids | `tests/lib/gates/sources.spec.mjs :: the Markdown Sources view rejects an unknown kind, readiness, or sensitivity, including secret` |

## Context

`checkLedger` reads the JSON view and validates each field independently; `checkSourceTable` reads the Markdown view and only checks presence plus id symmetry. `checkCoverage` already validates its enums, which is why the Sources omission is a gap rather than a deliberate looseness. Nothing in the gate compared the ledger to `state.bp_sha256`, although `structure` and `record` already compare `input/BP.md` and `RUN_RECORD.bp_sha256`.

## Goals / Non-Goals

- Goals: one shared field predicate for both views; an explicit BP binding; the two views cannot disagree on what is legal.
- Non-Goals: no change to coverage enums, D-ID resolution, or the legacy (`run_schema_version` absent) escape.

## Decisions

- `checkBpBinding` runs after the ledger loop so it can name a missing `SRC-1`, a non-`bp` kind, and a fingerprint mismatch independently — one error names the actual defect.
- The Markdown view calls the same `checkSourceFields` with a ` in ## Sources` suffix, so a value rejected on one view is rejected on the other.
- A missing `state.bp_sha256` is its own error: it means the run cannot verify the binding, not that the ledger is right.

## Alternatives

- Comparing the two views to each other instead of to `state.bp_sha256`: rejected — two views that agree on a wrong fingerprint are exactly BUG-253's reproduction.
- Validating enums only in the JSON view and deriving the Markdown view: rejected — a human edits the Markdown table first, and the spec requires both views to name the same values.

## Risks / Trade-offs

- A hand-authored ledger with a `not_available` BP fingerprint now fails; the spec says `SRC-1` carries the BP fingerprint, so the ledger must state it.

## Migration Plan

- None: scaffolded ledgers already seed `SRC-1` from `bp_sha256`.
