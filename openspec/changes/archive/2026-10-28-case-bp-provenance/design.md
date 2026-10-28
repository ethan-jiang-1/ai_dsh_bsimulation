# Design

## Context

`bsim init` copies the BP text into `input/BP.md`, hashes it into
`state.bp_sha256`, and renders the hash into `RUN.md`. The case never records the
file it was given. FAQ 24 asks user content to keep a reference plus a version or
hash; we keep bytes plus a hash, so the copy is self-verifying but not
self-describing.

Two constraints shape the fix: 67 R6 (no absolute machine path inside a case, so
the tarball stays portable) and the identity rule (a run's identity record is
write-once; adding a field there is a protected identity change).

## Goals / Non-Goals

- Goal: a case can name the BP it was created from, in a form that travels.
- Goal: no identity-record change, no schema bump, no new gate.
- Non-goal: reverse lookup from hash to path, content diffing against the
  original, or backfilling old cases.

## Decisions

- **A sibling note, not a state field.** `input/BP.source.json` sits next to the
  frozen copy, travels with it, and is written by the same command. `state.json`
  stays machine state; `RUN_RECORD.md` stays the write-once identity.
- **Basename only.** The digest is the identity; the name is a human label. A
  directory component would leak the operator's machine and would be wrong the
  moment the case moves.
- **No gate.** The note is audit, not a contract input. A missing note is a
  legacy state, not an error, so the structure gate ignores it.
- **Same atomic init.** The note is written inside the staging directory before
  the rename, so a failed init never leaves a half case with a note pointing at
  a missing copy.

## Alternatives

- **`bp_name` in `state.json`.** Rejected: it changes the identity surface for a
  label and would drag the change into the protected path.
- **Only `RUN.md`.** Rejected: it is a rendered view written once, not a home for
  a fact, and `bsim status` cannot read it.
- **Keep only the hash.** Rejected: the card's input row then cannot answer
  "which BP", which is exactly the review finding.
- **Store the full source path.** Rejected: violates R6 and breaks on a move.

## Risks / Trade-offs

- [Two BPs share a basename] → The digest still disambiguates; the name was only
  ever a label.
- [The note is hand-edited] → Same threat model as the receipt and the decision
  rows: the gates detect inconsistency, not authorship; the digest is the check.
- [A user reads the note as proof the original is unchanged] → The card states
  the note records origin at capture time, not the current state of the source.

## Migration Plan

None. New cases get the note; existing cases without it stay valid and are not
rewritten. Export/import copies the note with the case because it lives under
`input/`.
