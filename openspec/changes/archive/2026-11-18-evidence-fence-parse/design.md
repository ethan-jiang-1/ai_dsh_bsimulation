# Design

## Context

A card's `## 红绿证据` block carries the reverse patch inside a ```diff fence. The
reader (`redGreenEvidence`) takes the text between ```diff and the next ``` it finds.
That works until the patch itself quotes a fence — for example a reverse patch for a
README install block, whose context lines are ` ```sh ` and whose changed line may be
`-```sh`. The first inner fence then ends the card's block, the patch is cut in half, and
`prove-red` hands a truncated patch to `git apply`, which reports `corrupt patch`.

This is not hypothetical: the install-guidance card for BUG-108 hits it.

## Goals / Non-Goals

- Goal: the patch is read to the card's own closing fence (a line of exactly three
  backticks, optional trailing whitespace), whatever the patch quotes.
- Goal: existing cards parse exactly as before.
- Non-goal: change the fence language, the card template, or the section boundary.
- Non-goal: relax `git apply` (a truncated patch must keep failing there).

## Decisions

1. **Close on a line, not a substring.** The regex becomes
   `/```diff\r?\n([\s\S]*?)\r?\n```[ \t]*(?:\r?\n|$)/`: the closing fence must start a
   line and be followed by optional spaces/tabs and a newline or end of text.
2. **Trim the captured patch only.** The leading `\n` is consumed by the pattern; the
   trailing newline is not part of the patch, so `git apply` sees exactly the diff.
3. **One regression, applied.** The test parses a card whose patch contains ` ```sh ` in
   context and `-```sh`/`+```sh` as changes, then applies it to a fixture file — the same
   experiment `prove-red` performs.

## Alternatives

- **Require a longer fence in the card** (` ````diff `). Rejected: the card template and
  every existing card use three; the fix would churn every card.
- **Escape backticks in the patch.** Rejected: the patch must be byte-exact for `git apply`.
- **Store the patch outside the card.** Rejected: the card is the evidence (the method's
  "reverse patch is the fix"); a second file is a second source.

## Risks / Trade-offs

- A card that (incorrectly) puts a ``` line inside the patch and then more evidence would
  now read to the next own-line fence; the section boundary (`## 修复关联`) still caps it
  because the capture is within the section body.
- A patch ending without a trailing newline still parses (the alternative end-of-text).

## Migration Plan

No migration. Land the regression red, fix the parser, re-run the backlog tests and
`prove-red` for the card, and archive.
