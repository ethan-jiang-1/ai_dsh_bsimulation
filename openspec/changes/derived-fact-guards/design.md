# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-210 | a suite is added to `tests/contracts/` | the README's "Thirty-one" stays | `tests/contracts/doc-structure.spec.mjs` :: `the contracts README counts the suites it lists` |
| BUG-212 | the current schema moves to v11 | run-gates still says v10 is current | `tests/contracts/spec-trace.spec.mjs` :: `the specs name the current run schema the pack writes` |

## Context

Both carriers are documentation that restates a code fact: a directory's suite
count and the pack's current schema number. The doc-maps gate keeps the README's
*table* complete, and the trace table keeps requirements proven, but neither
compares a number.

## Goals / Non-Goals

Goals: two mechanical comparisons; correct both carriers.

Non-goals: changing the product, rewriting v10 scenarios, or adding a third
copy of the numbers.

## Decisions

1. **Compare against the source, not a constant.** The README guard counts
   `*.spec.mjs` on disk; the schema guard imports `RUN_SCHEMA_VERSION`. Neither
   test hard-codes 33 or 11.
2. **The number words live in the test.** The README spells its count in words;
   the test maps the word to a number (a small table) so the prose stays prose.
3. **v10 scenarios stay.** They describe a supported version, not "current"; the
   requirement sentence is the only claim about currency.
4. **One line in `docs/spec-trace.md`.** The MODIFIED requirement keeps its row;
   the guard is a separate suite, so no new row is required.

## Alternatives

- **Rewrite the README to not state a count** (lost): the count is useful to a
  reader; the guard keeps it honest at no cost.
- **Derive the spec sentence from code at build time** (lost): specs are hand
  authored prose; a test comparison is the same guarantee with no generator.
- **Drop the "current (vN)" phrase entirely** (lost): a reader needs to know what
  a new run writes; keeping it with a guard is better than omitting it.

## Risks / Trade-offs

- The word-to-number table covers 20–40; a count beyond that fails loudly rather
  than silently, which is the right direction.
- The schema guard only matches the exact phrase "current `run_schema_version`
  (vN)"; a rephrased sentence would escape it (documented residual).

## Migration Plan

No migration.
