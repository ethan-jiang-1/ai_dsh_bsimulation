# Design

## Context

`parseDocument` builds `lines`, `fences`, `sections`, `byName`, and the table/key views.
`scanFences` marks fenced lines; every reader skips them. There is no comment state, so a
`<!--` region is ordinary text: headings and table rows inside it are structure. Level-1
headings are skipped before `sections`, so `wireSectionHierarchy` cannot use them as
boundaries. `findSection` looks up `byName` (the first section of any level).
`splitRow` strips a trailing `|` with a regex before the escape-aware scan.

## Goals / Non-Goals

- Goal: one visible-line model shared by every read.
- Goal: section level and the H1 boundary are exact.
- Non-goal: parsing HTML blocks other than comments.
- Non-goal: changing the fence rules or any required section name.

## Decisions

1. **G21 comment scan.** `scanComments(lines, fences)` walks each unfenced line, removes
   `<!-- … -->` ranges from a parallel `visible[]` array, and marks the lines it touched.
   A fence is literal (a comment marker inside a fence is code). An unclosed comment is a
   `G21` issue, so reads fail closed.
2. **Structure reads the visible lines.** Heading, table, key, label, and header scans use
   `visible`; `md.mjs`'s line/content/body reads do too. A commented heading is neither a
   section nor a table owner (G8 and ownership are unaffected).
3. **All headings are boundaries.** `parseDocument` collects every heading (level 1
   included); `wireSectionHierarchy` ends a section at the next heading of level ≤ its own.
   A level-1 parent is keyed `title:<line>` so distinct titles do not collide in G8.
4. **Level-exact lookup.** `findSection` matches the requested level (default 2). A missing
   level falls back to `byName` only to re-raise a G8 ambiguity, so a generic read still
   fails closed on a cross-parent duplicate while `###` alone does not satisfy `##`.
5. **Escaped trailing pipe.** `splitRow` strips the outer pipes itself: a trailing `|` is
   an edge only when an even number of backslashes precede it. The scanner keeps `\|` as
   content, matching the existing internal-escape contract.

## Alternatives

- **Strip comments before parsing.** Would break line-number reporting and section
  offsets; the parallel `visible[]` keeps indices aligned.
- **Key `byName` by level.** Would change the public doc shape and the G6 test; a
  level-aware lookup is narrower.
- **Unescape `\|` to `|`.** Rejected: the internal-escape test pins the lexical value; the
  bug is only that the trailing pipe was dropped.

## Risks / Trade-offs

- A comment inside a table row is removed from the cell text; that is the intent (comments
  are not content).
- An unclosed comment now fails a read that previously passed; the corpus and gates will
  surface any shipped document that has one.
- A `###`-only section that a human expected to satisfy a gate now does not; the gate names
  the missing section, which is the contract.

## Migration Plan

No migration. Land the five regressions red, change the parser and the readers, run the
lanes, re-cut the artifact, and archive with the cards.
