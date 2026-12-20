# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-049 (one change, not per file), R-052 (public-seam proof), R-053 (no baseline relaxation); no new rejected route.

## Goals / Non-Goals

- Goal: give the 10 Round 1 defect families ledger metadata (`label`/`owner`/`asset`/`status`) so `escape-rate --families` reads like a next-wave probe map instead of bare `live` rows.
- Non-Goal: no new gate, no second family ledger, no rewrite of archived bug cards, no blanket metadata for every other family slug.

## Decisions

- owner comes from the Round 1 change proposals' Owner files; asset is the family's `- 永久回归:` file; status is `covered` because each family has landed permanent regressions.
- Do not add Round 1 membership to the `bugs` mapping: card frontmatter `family` is the membership source; the ledger only carries metadata, so history is not rewritten and there is no second mapping to drift.
- Two tests: a repo-truth assertion that all 10 ledger entries are complete and the report row equals the ledger fields, plus a temp-root fixture that proves the report reads label/owner/asset/status from the ledger.

## Alternatives

- Put the Round 1 bug→family mapping in `bugs` too: rejected; frontmatter already owns membership and a duplicate mapping would drift.
- Add a gate requiring metadata for every family: rejected; this change only covers the Round 1 ten, and other old families still show bare `live`.
- Promote to openspec/rejected/: no (repo-local family metadata; no durable rejected route)

## Risks / Trade-offs

- owner/asset are hand-written strings and can drift after file renames; the test checks non-empty and report-from-ledger, not path existence.
- Unregistered families still show bare `live`; that is visible legacy, not an implicit promise of this change.

## Migration Plan

- none
