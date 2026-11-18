# Design

## Context

`md.mjs` already answers structural questions through the grammar parser: `hasSection`
(heading exists outside fences), `sectionBody` (unfenced body), `sectionTable` (the one
table). The gates then apply per-artifact rules. The five holes are all "the section
exists but the body has no data":

| gate | section | old check | hole |
|---|---|---|---|
| assessment | Core conclusion / Human decisions needed | `hasSection` | empty/fence-only body |
| basis | Readiness Summary | `hasSection` | header+delimiter only |
| sources | Coverage | `sectionTable` | zero data rows |
| final | every required section | `sectionBody === null` | empty/fence-only body |
| panel | four reports | first non-empty body line | `###` heading or table scaffold |

## Goals / Non-Goals

- Goal: one predicate answers "does this section carry content?", used by all five gates.
- Goal: keep the grammar's fenced-text rule (a fence is never content) and the table
  parser's shape checks.
- Non-goal: change section names, the rows/columns requirements, the D-*/SRC-*
  reconciliation, or allow/deny empty `kill_criteria`.
- Non-goal: reject short content; "None." is a real answer and stays content.

## Decisions

1. **`sectionContentLines(text, heading)`.** Reuse `docOf`/`findSection`; walk the body
   outside fences; drop blank lines and headings; for each table block drop the header row
   and delimiter rows and keep the data rows; keep all other lines (prose, list items).
   `hasSectionContent` is its boolean form.
2. **Table header vs data.** A table block is consecutive `|` lines outside fences; the
   first is the header, a delimiter line matches `^:?-{3,}:?$` per cell, and lines after
   the delimiter are data. A header-only table therefore has no content, which covers
   `basis` Readiness Summary and `sources` Coverage without a second predicate.
3. **Gates keep their own messages.** `assessment`/`final` say "section is empty",
   `basis` says "Readiness Summary has no data rows", `sources` says "Coverage has no
   data rows", `panel` keeps "empty or a placeholder". The shared helper is the rule; the
   wording stays the owner's.
4. **Panel's `reportContent` returns the first content line.** A report with only a
   heading or a table header yields `''`, which the existing placeholder branch already
   reports. Header-key reports (`Consensus: …`) are unchanged.
5. **Final's `Open gaps`.** It keeps its dedicated `none` allowance and its own empty
   check; the new rule runs for the other required sections (and would agree with it).

## Alternatives

- **Per-gate regexes.** Rejected: five copies of "content means not structure" drift, and
  the grammar already exposes fences and tables.
- **Require a minimum length or a word count.** Rejected: "None." is a valid conclusion;
  length is not the contract.
- **Use `sectionTable(...).data` everywhere.** Rejected: prose sections have no table, and
  a section may mix prose and a table.

## Risks / Trade-offs

- Fixtures and tests that built placeholder-shaped artifacts become red; each is fixed by
  giving the section real content (the same change), not by weakening the predicate.
- A section whose only content is a table *inside* a list or blockquote is not counted as
  prose; the grammar treats it as text, and a document that needs a table should use the
  table form (the artifacts already do).
- `sectionContentLines` parses the whole document once per section; artifacts are small
  and the gates already parse per query.

## Migration Plan

No migration. Land the five regressions red, add the helper, wire the gates, run
`pnpm test:spec`, re-cut the artifact, and archive with the cards.
