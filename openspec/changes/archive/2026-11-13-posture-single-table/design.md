# Design

## Context

`sectionTable` deliberately returns the first table under a heading; that is
right for optional tables, but the posture contract says a v11 frame declares
one posture table. Two tables are a shape error, not a precedence question.
`parsePosture` is the single reader used by the `frame` gate and the compass, so
the duplicate check belongs there.

## Goals / Non-Goals

- Goal: a second `## Run posture` heading makes the gate red and the compass
  show `none`.
- Goal: exactly one table keeps the existing field/enum/source/note checks.
- Non-goal: parsing both tables and merging them.
- Non-goal: a generic duplicate-heading rule for every section; only the posture
  contract requires exactly one table.
- Non-goal: a schema bump; v11 already requires the table.

## Decisions

1. **Count headings before reading the table.** The parser scans lines for
   `^##\s+Run posture\s*$` (case-insensitive, trimmed). More than one returns
   `{present:true, errors:[...]}` before `sectionTable`, so the gate reports a
   duplicate rather than "missing" or a value error.
2. **Keep the error in the existing `errors` array.** `checkFrame` already
   prepends `posture.errors`; the compass already treats any error as `none`.
3. **Do not select a "winning" table.** Choosing the first is exactly the current
   defect; choosing the last would be a second implicit rule.

## Alternatives

- **Gate-level duplicate check**: the parser is the single reader; a second
  check in `checkFrame` would not protect the compass.
- **Treat the second table as an ordinary continuation**: it is a different
  section heading, not a table row; merging would hide contradictory values.
- **Schema bump**: unnecessary; v11 already says one table.

## Risks / Trade-offs

- **A frame with an example posture table in prose**: a fenced code block that
  contains `## Run posture` would be counted. The rest of the markdown parser is
  line-oriented and not fence-aware; this is a known limitation of the same
  parser family. The frame template has one real table and no example heading.
- **Old v11 frames with two tables**: they were already invalid by contract; the
  gate now says so. No migration is needed because a duplicate table has no
  defined meaning.

## Migration Plan

- No data migration. A v11 frame with one table is unchanged.
- A v10 frame skips the posture rule as before.
