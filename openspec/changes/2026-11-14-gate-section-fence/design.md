# Design

## Context

`has(text, needle)` is a case-insensitive substring over the whole document.
Three gate checks use it for structure, so a fenced example supplies the text
while the real section is absent.

## Goals / Non-Goals

Goals: a fence-aware structural predicate shared by the gates, and a negative
test for each gate. Non-goals: a full Markdown parser, nested-fence support, or
changing non-structural prose checks.

## Decisions

1. **One line scanner.** `md.mjs` marks fence markers and their contents; sections
   and required lines only count outside that region.
2. **Use it where structure is the predicate.** `structure` uses `hasLine`,
   `assessment`/`basis` use `hasSection`; `has()` stays for genuine prose checks.
3. **Keep section readers consistent.** `sectionBody`/`sectionTable` also ignore
   fenced headings so a gate cannot read a table from an example block.

## Alternatives

- **Regex with a negative fence lookbehind** (lost): brittle across `~~~`/```
  and long documents.
- **Strip fences before every gate** (lost): hides the distinction and changes
  what section readers return; a scanner is the one seam.

## Risks / Trade-offs

- A malformed unclosed fence hides the rest of the document; the gate fails
  closed, which is the correct direction.
- Fence tracking is line-based; nested fences remain an accepted limit.

## Migration Plan

No data migration. Existing documents with real sections pass unchanged.
