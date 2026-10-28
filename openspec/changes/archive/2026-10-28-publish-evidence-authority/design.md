# Design

## Context

`bsim publish` currently checks the receipt first and returns before
`describeSessionLookup`, so a receipt wins over a readable log even though
`run-protocol` says the log is primary. `run-gates` was never updated by
`2026-10-27-portable-present-evidence`, so it still states a log-only rule and
makes an unset `DSH_HOME` fatal. The receipt (schema 1) carries `session_id`,
`seq`, `call_id`, `turn`, and a case-relative `path`; the session event carries
`seq` and `data.callId`. Everything needed to reconcile already exists.

A moved case is the hard case: the log still records the pre-move absolute path,
so path comparison fails, but `seq` identity survives the move.

## Goals / Non-Goals

- Goal: one evidence rule, stated identically in `run-gates` and `run-protocol`.
- Goal: a receipt cannot outrank a readable log; a disagreement fails closed.
- Goal: a portable case with no reachable log still publishes, and says so.
- Non-goal: signing, log copying, a new event type, a schema bump, or backfill.

## Decisions

- **Precedence is by reachability, not by artifact type.** Readable log -> log is
  the evidence. No readable log -> receipt is the evidence.
- **Reconcile on `seq`, then `call_id`.** `seq` is the identity of the event in
  the log and survives a case move. `call_id` is compared only when both sides
  carry it, because older logs may omit it. The receipt's case-relative `path` is
  what proves "this receipt is about this case's FINAL"; the log's stale absolute
  path is never used after a move.
- **A mismatch fails closed.** A receipt that cannot be located in a readable
  log is a declaration without corroboration; accepting it would restore the
  two-authority problem this change removes.
- **Label the source truthfully.** The check-log detail is `session log` or
  `receipt-only` (with the unsupported generation appended when relevant), not
  the ambiguous `receipt`.
- **`run-gates` keeps its requirement name.** Renaming it would churn
  `docs/spec-trace.md` and the archived delta for no behavioral gain.

## Alternatives

- **Receipt-first with a warning when the log disagrees.** Rejected: a warning
  is not a gate, and the case would still reach `accepted_working_view` on an
  uncorroborated declaration.
- **Log-only (leave `run-gates` as written).** Rejected: it deletes the
  portability the receipt exists for and would break every moved case.
- **Sign the receipt.** Rejected: no key management in the pack; a local
  signature is not a trust boundary and would overstate what the artifact is.
- **Copy the log into the case.** Rejected: duplicates the history home and
  creates a second execution store.

## Risks / Trade-offs

- [A hand-edited receipt now blocks publish when the log is readable] → That is
  the intended fail-closed direction; the error names both paths so the operator
  can delete the bad row or restore the log.
- [A receipt written before this change lacks `seq`] → It fails only when a
  readable log exists; with no log it still publishes. The receipt writer has
  always required a non-negative `seq`.
- [A compacted or rewritten log could move `seq`] → DSH appends generations and
  compaction keeps event identity; if this ever changes, the adapter's supported
  generation list is the place to notice it.

## Migration Plan

No case migration. Existing receipts are schema 1 and already carry `seq`. The
first difference is behavioral: a receipt that disagrees with a readable log now
fails instead of publishing. The data card and the pack README name the
`receipt-only` label so an operator can tell which source was used.
