# Design

## Context

`headerValue` scans the whole document; the final gate uses it for
`outcome_kind`, so a section body satisfies an identity field. The v2 digest
canonicalizes a readiness column by exact lowercase header, while the sources
gate lowercases headers, so a mixed-case header splits the two readers.

## Goals / Non-Goals

Goals: a top-block header reader for FINAL, and one case-insensitive header-name
comparison for the digest. Non-goals: a general header parser rewrite, changing
v1 positions, or moving every header to the top block.

## Decisions

1. **Top block means before the first real `##`.** `topHeaderValue` stops at an
   unfenced `##` heading; a section-body line cannot answer an identity field.
2. **Header names are trimmed and lowercased.** The digest uses the same
   comparison as the table reader; data cells keep their value.
3. **Keep `headerValue` for non-identity scans.** Other callers that intentionally
   search a document keep their behavior; only the FINAL outcome field narrows.

## Alternatives

- **Require a fenced identity block** (lost): the template has no marker; the
  first-heading boundary is already the document's shape.
- **Change `headerValue` globally** (lost): it would silently alter unrelated
  readers and their tests.
- **Normalize the whole BASIS text** (lost): the digest must canonicalize only
  the readiness cell, not content.

## Risks / Trade-offs

- A FINAL with the outcome after the first section now fails; that is the
  contract and the template places it at the top.
- A mixed-case header with duplicate columns remains ambiguous; the first match
  wins, as elsewhere.

## Migration Plan

No data migration. A FINAL with the outcome at the top and a canonical Sources
header is unchanged.
