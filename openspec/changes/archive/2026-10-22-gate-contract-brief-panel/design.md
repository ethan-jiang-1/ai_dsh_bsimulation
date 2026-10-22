# Design

## Context

The final gate already checks sections, the evidence map, TBD/TODO, and an H2
row recorded at the review route. It did not read the human row, so a FINAL
could say "decision: pending" and still pass. The panel gate rejects an unfilled
field and empty verdict arrays, but a brief with labels and no Basis/scenario
reference is still "filled" by its definition.

## Goals / Non-Goals

Goals: a FINAL human row that names a real decision id; a non-empty open-gaps
body; a panel brief that names the frozen Basis and scenario inputs.

Non-goals: citation quality, independence proof, dissent quality, model-quality
claims.

## Decisions

- **A `DEC-*` reference must exist.** The human record is a pointer to the
  append-only ledger, so the gate extracts `DEC-\d+` and requires each id in
  `decisions/DECISIONS.md`. A free-text "human approved" is not a decision row.
- **Open gaps is content, not a heading.** An empty body fails; "none: no open
  gaps" is content and passes.
- **Brief freeze is a content check.** Require at least one `B-*` and one
  scenario reference (`S-*` or base/upside/downside). The live `acme` brief
  names B-* and base/upside/downside, so it passes; mtime ordering is not used
  because file copies reset timestamps.

## Alternatives

- Require the exact `DEC-*` that the disposition row created: rejected; a FINAL
  may cite an H1 route or a later human decision, and the gate only needs a real
  row.
- Require `basis_digest` in the brief: rejected; the digest is optional in the
  fixture and `B-*` refs are the actual frozen inputs.
- Check brief mtime <= verdict mtime: rejected; copies and editor saves make it
  unreliable.

## Risks / Trade-offs

- Historical FINALs may fail the new gate. There is no live FINAL in the current
  runs; `sample-1` is historical and already fails structure.
- The brief check can be satisfied by one B-* and one scenario token; it is a
  floor, not a proof of intellectual honesty. That is why the spec keeps the
  human review point.

## Migration Plan

No data migration. New FINALs cite a real `DEC-*`; new briefs name a Basis and a
scenario. Existing artifacts that fail are repaired by their owner, not
grandfathered.
