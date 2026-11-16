# Design

## Context

The trace test extracts the proof cell, checks the file exists, and then uses
`read(file).includes(testName)`. A substring, a comment, or another test whose
title contains the text passes. `checkOpenSpec` does not validate proof titles
at all, so `docs/spec-trace.md` can name a non-test and stay green.

## Goals / Non-Goals

Goals: a proof names an exact `test('...')` title in the named file; gate/human
forms remain exempt. Non-goals: changing requirements, proof rows, test titles,
or the run-protocol map.

## Decisions

1. **Extract exact test titles.** `testTitles` matches
   `test(<quote>title<quote>, ...)` for single, double, and backtick quotes,
   including escaped quotes and multi-line strings; the title is the captured
   string.
2. **Share one checker.** `proofTitleErrors(root)` parses trace rows, skips
   `gate:`/`human:`, resolves the file, and requires exact membership. The
   spec-trace test and `checkOpenSpec` both call it.
3. **Keep the form check in the test.** The test continues to enforce the
   `\`path\` :: title` shape; the new helper reports a missing file or a
   non-exact title, not a second grammar.
4. **Add one temp-root case.** `a proof must name a real test title` writes a
   trace with a substring, a comment, an exact title, and gate/human forms; the
   first two fail and the latter three pass.

## Alternatives

- **Keep `includes` and add a title list only in the test** (lost): the gate
  would still accept a substring on `pnpm openspec:check`.
- **Parse the Markdown/JS AST** (lost): the trace names a test string, not a
  call graph; a quoted-title extraction is enough for the documented form.
- **Require a unique title across all files** (lost): a title is scoped to its
  file; the trace row names the file.

## Risks / Trade-offs

- A test built from a dynamic title (concatenation or a variable) cannot be
  named exactly; the trace must name a literal test title, and a dynamic suite
  needs a stable title.
- A title containing the same quote is handled by the escape pattern; unusual
  Unicode is compared verbatim.

## Migration Plan

No data migration. Every current proof row already names an exact title; the
doctored proof used in the card is rejected.
