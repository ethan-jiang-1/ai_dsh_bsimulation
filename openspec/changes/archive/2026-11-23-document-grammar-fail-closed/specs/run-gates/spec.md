## ADDED Requirements

### Requirement: Artifact grammar parser enforces exact inline code delimiters, whitespace-only closing fences, comment reopen re-stripping, and G11 delimiter row width

`packages/bizsim-pack/src/lib/document.mjs` SHALL match `N`-backtick inline code spans only against exact-length `N`-backtick closing runs, SHALL close a fenced block only on a line with optional horizontal whitespace after the fence marker, SHALL continue comment scanning after a multiline comment closes mid-line, SHALL inspect comment-stripped `visible` lines when detecting table boundaries, and SHALL enforce `G11` width equality on the delimiter row as well as data rows.

#### Scenario: Comment reopen, trailing-text fence line, and nested backticks stay invisible

- **WHEN** a document reopens `<!--` on the closing line of a multiline HTML comment, contains a line starting with ` ```info ` inside a fence, or nests `M > N` backticks inside an `N`-backtick inline code span inside a comment
- **THEN** `parseDocument` keeps all commented and fenced content invisible without leaking headings or tables

#### Scenario: Commented pipe line preserves following table and mismatched delimiter width fails G11

- **WHEN** a real Markdown table follows a commented-out line beginning with `|` or has a delimiter row whose cell count differs from its header row
- **THEN** `sectionTable` returns the real table after the comment and rejects the mismatched delimiter row with `GrammarError` (`G11`)
