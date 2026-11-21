# Design

## Context

`stripComments` hides an opening `<!--` inside an inline code span, but once a
comment is open its `-->` scan does not consult inline code. `scanStructure` has
a second open-comment branch with the same direct `indexOf('-->')`. A commented
table with `` `-->` `` therefore becomes visible again.

## Goals / Non-Goals

Goals: one comment-close boundary that ignores `-->` inside an inline span, used
by both open-comment scanners. Non-goals: changing table-cell splitting, fence
precedence, G21, or the BUG-184 opening rule.

## Decisions

1. **Add `commentClose(line)`.** Scan for the next backtick and the next `-->`;
   while a backtick opens a span before the `-->`, skip to the span end and keep
   scanning. An unclosed span falls back to the first `-->` (literal text).
2. **Use it in both open-comment branches.** `stripComments` when `open` is true,
   and `scanStructure` when `inComment` is true. The close index is now the same
   fact in both.
3. **Leave `inlineCodeEnd` as the one span-boundary helper.** `commentClose` calls
   it; no third scanner.

## Alternatives

- **A regex that ignores `-->` after a backtick** (lost): it cannot track a
  closing run or multiple spans, and would be a second inline-code grammar.
- **Only patch `stripComments`** (lost): `scanStructure` would still see the
  comment as closed, and the two readers would disagree.
- **A full Markdown comment parser** (lost): the grammar is deliberately small
  and rule-id owned.

## Risks / Trade-offs

- A span that contains `-->` but is unclosed is treated as literal, so the
  comment closes at the first `-->`; this preserves the old behavior for the
  malformed case.
- Multiple spans on one line are skipped one at a time; the first `-->` outside
  them closes the comment.

## Migration Plan

No migration. Parser fix plus a corpus case.
