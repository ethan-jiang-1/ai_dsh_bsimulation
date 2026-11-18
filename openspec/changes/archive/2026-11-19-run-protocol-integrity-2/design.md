# Design

## Context

`mutateState` serializes writers with `.bsim.lock` and re-reads the state under it, but it
has no way to say "this patch was computed from revision N". `advance` reads the state
before the gates and parks on the lock; the write then applies the stale target. `rerun`
under its own lock resets four fields but not `comparison_round`, and `comparisonSet`
scans every select row ever recorded. `ledger.mjs` guards `--candidates` (the set) but the
`--candidate` branch only checks the directory.

## Goals / Non-Goals

- Goal: a write refuses when the fact it was computed from changed.
- Goal: a rerun starts a fresh comparison identity.
- Non-goal: changing the phase graph, the retry cap, or the set membership rule.
- Non-goal: making every writer optimistic (only the read-then-decide moves).

## Decisions

1. **`mutateState(runDir, mutate, { expect, staleMessage })`.** The predicate runs on the
   fresh state inside the lock; false throws before the patch and the atomic write, so
   nothing moves. The default message names the revision.
2. **`advance` expects `phase` and `revision`.** The transition and gates were decided on
   that snapshot; a mismatch means another writer committed, so the command refuses and
   tells the caller to rerun. `publish` and other single-shot writers keep the default.
3. **`rerun` archives the ledger with the iteration.** `decisions/` joins the archived
   directories and the template ledger is restored, so the old select row and the old
   comparison round leave the live run (`comparison_round = 0`). `comparisonSet` stays a
   read of the live ledger: an empty ledger means no set.
4. **The single selection respects the set.** When `comparisonSet` is non-null, a
   `--candidate` outside it throws before the row is appended; a member selection is still
   allowed (it chooses within the set without changing membership).

## Alternatives

- **Compare-and-swap on the state file.** The lock already serializes; the missing piece is
  the expectation, not the lock.
- **Scope `comparisonSet` by the round number.** Rejected: a single selection records no
  round, so a legitimate one-candidate route would read as no set; archiving the ledger is
  the owner-level fix.
- **Forbid every single selection after a set.** Rejected: choosing a member for the next
  attempt is the documented PEV flow.

## Risks / Trade-offs

- A slow advance now fails instead of overwriting; the caller reruns, which is the contract.
- A rerun now archives the previous iteration's ledger; a reader of the old decisions finds
  them under `history/iter-<n>/decisions/`.
- The refusal message names the phase and revision; tests assert the message.

## Migration Plan

No migration. Land the three regressions red, change the state/ledger/rerun paths, run the
lanes, re-cut, and archive with the cards.
