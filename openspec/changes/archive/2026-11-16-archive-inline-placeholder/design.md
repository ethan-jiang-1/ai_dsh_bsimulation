# Design

## Context

The BUG-091 inline pass matches `_backlog/...` with a character class that
includes `.` and skips only `<`, `*`, and `{{`. An ellipsis placeholder such as
`_backlog/issues/...` therefore looks like a card path whose live and archive
targets are both missing. The two current instances were removed from the
archived cards while landing BUG-089/091, but the predicate would reject the
next placeholder.

## Goals / Non-Goals

Goals: an ellipsis placeholder is not a card pointer. Non-goals: changing the
real-pointer, Markdown, or live inline predicates, or historical archive paths.

## Decisions

1. **Skip a token containing `...`.** The existing skip list (`<`, `*`, `{{`)
   gains `...`. The token is a documentation placeholder, not a path.
2. **Keep a real missing pointer an error.** The _backlog/issues/gone.md case
   still reports; only the ellipsis is exempt.
3. **Lock it with a temp-root case.** The test writes an archived bug card with
   an ellipsis token and asserts `checkDocsLinks` is green.

## Alternatives

- **Require a `.md`/known card suffix on the token** (lost): `_backlog/issues/...`
  would be skipped by the suffix rule, but a placeholder without an extension is
  still a placeholder; the ellipsis is the direct signal.
- **Remove the backticks from the archived cards only** (lost): that is the
  artifact patch; the next card would repeat the false positive.
- **Drop the inline pass** (lost): it catches real missing card pointers.

## Risks / Trade-offs

- A genuine card path containing `...` in a filename is skipped; repository
  paths do not use ellipses, and the placeholder form is the only current case.
- The test count changes by one; the tracked suite census is regenerated in the
  same change.

## Migration Plan

No data migration. The archived cards already have their placeholders
unbackticked; the predicate now matches that intent.
