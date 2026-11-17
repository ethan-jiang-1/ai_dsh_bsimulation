# Design

## Context

Two checks read a test suite as text. `testTitles` extracts exact `test('...')` titles
so `docs/spec-trace.md` can name a real assertion; `testCount` counts `test(` cases so
the suite census fails when a suite's case set changes without a re-record. Both first
strip "comments" with `/\*[\s\S]*?\*/` and `(^|[^:])\/\/[^\n]*`.

That regex pair is not a lexer. A fixture string containing a glob (`checks/probe/<glob>.mjs`)
opens a block comment; a `//` inside a string closes a line early. Measured on the real
tree: one added fixture took `repo-gates` titles from 34 to 24 (a live spec-trace row
went red), and the census recorded 38 cases for a file that runs 40. The two owners
already carry the same comment-stripping text, which is how the same defect landed in
both.

## Goals / Non-Goals

- Goal: one comment stripper with lexical state for strings/templates, used by both
  title extraction and case counting.
- Goal: a real comment still hides the code it contains (the reason a stripper exists
  here at all).
- Non-goal: parse JavaScript. Interpolations inside template literals are treated as
  string content; a `//` inside `${...}` would be kept, not stripped. A `test(` inside a
  template is not a title either way.
- Non-goal: handle regex literals. An unescaped `//` or `/*` is not valid inside a
  JavaScript regex (`/\/*/` is), so a regex literal cannot open a comment.
- Non-goal: change the title regex, the counted predicate, or the census shape.

## Decisions

1. **One `stripSourceComments` in `checks/gates/lib.mjs`.** Both owners import it; the
   two local copies are deleted. The defect is two implementations of one primitive, so
   the repair is one implementation.
2. **Walk the text once, carrying quote state.** On `'`, `"` or `` ` `` copy through to
   the matching unescaped quote; on `\` copy the next character; outside a literal, `//`
   skips to the newline (the newline is kept) and `/* ... */` becomes a single space.
3. **Replace a block comment with a space, not nothing.** `a/* x */b` must not become
   `ab`: joining identifiers can change what the title/count regexes see.
4. **Keep line comments' newline.** A title on the next line must stay on its own line
   for the line-based readers (`Delivery Record` fields, checkbox scans).
5. **No regex-literal state.** See Non-Goals: a comment opener inside a regex must be
   escaped, so skipping regex state cannot misread a real comment.

## Alternatives

- **Keep two copies and fix both.** Rejected: the drift is the bug; a third consumer
  would copy the next version of the regex.
- **Use a real JavaScript parser or a dependency.** Rejected: the gate runs on every
  commit and on arbitrary fixture sources; a parser is a new dependency, a new failure
  mode, and more than the invariant needs.
- **Strip only balanced fences.** Rejected: every suite contains strings; "which
  strings" is exactly what lexical state answers.
- **Treat `/*` as a comment only when it starts a line.** Rejected: `foo(); /* note */`
  is a real comment, and a glob at line start is still a string.

## Risks / Trade-offs

- A template literal's `${...}` expression is treated as text; a `test(` or a `//` there
  is ignored. That is the pre-existing behavior for template titles and is not a proof
  path.
- The census will change for suites that were being truncated; that is the point, and
  `pnpm test:census` records it in the same commit (a reviewer sees the count change).
- A future reader may be tempted to add regex state "for safety"; the comment in the
  helper explains why it is not needed.

## Migration Plan

No migration. Land the two regressions red, the helper and imports green, re-record the
census, and archive with the card.
