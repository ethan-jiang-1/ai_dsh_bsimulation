# Design

## Context

`packedDocProblems` scans a shipped document's backticked tokens and link targets. A token
matches a repository root when it starts with one (`REPO_ONLY`) or when the root follows a
boundary in `REPO_ONLY_ANY` — whitespace, `(`, `（`, `"`, `'`, or a backtick. A shell flag
carrying a path (`--out=docs/x.md`) has `=` before the root, which no boundary covers.

## Goals / Non-Goals

- Goal: a repository path in a flag assignment is a claim and fails the artifact check.
- Goal: keep the URL exemption, the pack-relative tokens, the diff-fence rule, and the
  root list unchanged.
- Non-goal: parse shell syntax; a boundary class is enough for the two forms a document
  writes (`=` and `:`).

## Decisions

1. **Widen the boundary class with `=` and `:`.** `--out=docs/x.md` and `--out: docs/x.md`
   both match; `https://example.com/docs/x` still does not, because a token that starts
   with a scheme is skipped before the boundary check and a link target is skipped for the
   same reason.
2. **One predicate, one test.** The fix is a one-line class change plus a regression that
   covers the two flag forms, a clean URL, a pack token, and a diff block.
3. **No shell parsing.** A path split across lines or built by concatenation is out of
   scope; the rule is about the literal claims a shipped document makes.

## Alternatives

- **Tokenize on shell punctuation.** Rejected: the gate would need a shell grammar for a
  claim a reader sees literally.
- **Reject any `docs/` inside a token.** Rejected: a legitimate pack-relative token or a
  URL could contain that substring.

## Risks / Trade-offs

- A document that quotes a flag example with a repository path is now red; that is the
  rule — a shipped document addresses an installed reader.
- `:` as a boundary could catch `key: docs/x.md` in prose; that is a real claim too.

## Migration Plan

No migration. Land the regression red, widen the class, run the checks lane and
`checkPackArtifact` on the real pack, and archive with the card.
