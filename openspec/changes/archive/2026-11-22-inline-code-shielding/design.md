# Design

## Context

`splitRow` splits a table row on every pipe that is not backslash-escaped. It
does not track inline backtick code spans. `stripComments` already tracks spans
with its own scanner, so the rule "inline code hides metacharacters" has one
consumer but no shared owner. A valid table cell such as `` `basis|sources` ``
therefore becomes two cells and the row fails G11.

## Goals / Non-Goals

Goals: one span-boundary helper, used by both the table splitter and the comment
scanner; a pipe in a span is cell content; a pipe outside a span still splits.
Non-goals: changing G11, fence precedence, comment precedence, the table shape,
or the renderer.

## Decisions

1. **Add `inlineCodeEnd(line, start)`.** It counts the opening backtick run,
   finds the first identical closing run, and returns the exclusive end (or -1
   when unclosed). This mirrors the scanner already in `stripComments`.
2. **`splitRow` copies a span verbatim.** When it sees an opening backtick and
   `inlineCodeEnd` succeeds, it appends the whole span and jumps past it. Pipes
   inside are never inspected. An unclosed span is literal text, so the old
   behavior is preserved.
3. **`stripComments` reuses the helper.** Its inline-code branch becomes the
   same boundary call; the comment behavior is unchanged.
4. **The corpus owns the contract.** The valid assessment register gains a row
   with `` `basis|sources` ``; the grammar corpus runs it through the real
   assessment gate.

## Alternatives

- **Split on every unescaped pipe and patch the width** (lost): the cell text is
  already wrong and every consumer inherits it.
- **A second inline-code scanner inside `splitRow`** (lost): it is the same fact
  in two places, the bug this change is meant to delete.
- **A full Markdown parser** (lost): the grammar is deliberately small and
  owned by rule ids; a dependency would change precedence everywhere.

## Risks / Trade-offs

- A multi-backtick span and a span containing an escaped pipe are boundary cases;
  the corpus and the existing comment scenario cover them.
- An unclosed span remains literal, so a malformed table keeps its old G11
  behavior instead of being silently accepted.

## Migration Plan

No migration. The change is a parser fix plus a corpus fixture.
