# Design

## Context

`distribution` is the capability that owns what a recipient gets. Its publish
requirement had been written when the decision was "floor only" (D93). On
2026-11-03 the host began *enforcing* `engines.dsh` at activation, so a floor-only
range would load a 0.3 host the pack never ran; D98 amended D93 to a bounded
tested range and the code followed. The main spec did not: the archive of
`2026-11-02-distribution-contract` merged the floor-only delta, and the later
amendment had no delta to merge.

The result is a precedence inversion. `docs/00-index.md` says the spec outranks
every explanation, so the wrong carrier is the authoritative one.

## Goals / Non-Goals

- Goal: one authority for the engine range, stated once, with a detector that
  couples it to the shipped manifest.
- Goal: keep the shipped range and D98 untouched — this is a reconciliation, not
  a rewrite.
- Non-goal: a general "spec text matches code" gate. That is unbounded and would
  be decorative; this change couples exactly one volatile fact that has already
  drifted once.
- Non-goal: changing the install/rollback sentences in `68-distribution.md`.

## Decisions

- **The range is repeated in three places on purpose, and pinned by a test.** The
  manifest is what the host reads; the spec is what an agent reads; `67` is what a
  distributor reads. A single-source render would be better, but the spec is
  prose-owned by the archive and cannot import a constant. A test that extracts
  the literal range from the requirement and compares it to the manifest is the
  smallest honest coupling.
- **The scenario that asserted the old behaviour is replaced, not deleted.** The
  archive keeps history; the live spec must state what is true now, including the
  refusal direction ("a range without an upper bound is refused").
- **The rename is explicit.** `RENAMED Requirements` plus a `MODIFIED` block, so
  the archive records that the title moved rather than silently changing the
  anchor other docs may quote.

## Alternatives

- *Leave the spec alone and add a warning to the docs.* Rejected: precedence says
  the spec wins, so the warning would itself be the drift.
- *Delete the whole requirement's engine clause and let `engines.dsh` be owned by
  `67`.* Rejected: the gate and the market both read the manifest; the spec still
  has to say which direction is correct, or the next agent re-decides it.
- *Change D98 back to floor-only to match the spec.* Rejected: rc.5 enforces the
  range, so a floor-only pack would load an untested host.

## Risks / Trade-offs

- The coupling test parses prose. It matches the literal range with a regex; if
  the requirement is reworded without the literal, the test fails loudly rather
  than silently passing, which is the intended failure direction.
- The requirement title changes, so any doc that quotes the old anchor needs the
  new one. `docs/spec-trace.md` is the only carrier that quotes it.

## Migration Plan

No data or runtime migration. Archive merges the delta into the main spec; the
test then turns the four carriers into one statement. Consumers of the old title
(`docs/spec-trace.md`) are updated in the same change.
