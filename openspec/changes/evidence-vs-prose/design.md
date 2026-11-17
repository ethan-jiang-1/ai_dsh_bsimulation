# Design

## Context

`checkDocsLinks` reads a Markdown file once and resolves two things over the whole text:
Markdown links (a Markdown link) and backticked inline paths. Archives are exempt by prefix, and
`docs/surface-redirects.md` is a declared dead-path registry. There was no rule for text
that is *stored data*: a card's `## 红绿证据` reverse patch is a git diff, and its links
are relative to the patched file, not to the card.

The install-guidance card demonstrated it twice: a `#development` fragment first (worked
around by rewording the README), then the `scaffold/AGENTS.md` link inside the
reverse patch, which cannot be worked around because the patch must stay byte-exact.

## Goals / Non-Goals

- Goal: a ```diff block is data and is not scanned as prose; a dead link in the card's
  prose is still red.
- Goal: other fences stay scanned — a path in a ```sh example is a real claim.
- Non-goal: change the token grammar, the archive exemption, or the dead-path registry.
- Non-goal: skip fenced *code* blocks generally; commands frequently name real paths.

## Decisions

1. **Strip ```diff blocks before the scan.** A small `withoutDiffFences(text)` removes
   `^```diff…^``` ` blocks (line-anchored close, optional trailing spaces), then the
   existing link and token code runs unchanged. The rule is narrow: only the fence whose
   language means "git diff".
2. **Keep everything else.** Prose links, other fences, and the archive pass are
   untouched; the same limitation (a link inside a prose line is a claim) stays.
3. **One regression with three facts** (patch link passes, prose link fails, ```sh
   example fails) so the boundary is observed, not asserted in prose.

## Alternatives

- **Skip all fenced blocks.** Rejected: ```sh examples name real files and a stale path
  there is exactly what the gate exists for.
- **Mark evidence blocks with a special fence language** (e.g. ```diffcard). Rejected: it
  changes the card template and every card for one parser rule.
- **Rewrite the offending document link to a URL.** Rejected: it works around this card
  and leaves the next one broken.

## Risks / Trade-offs

- A real broken link placed inside a ```diff block is no longer reported. A diff block is
  patch data by definition; the same paths are checked by `git apply` in `prove-red` and
  by the packed-doc checker for shipped documents.
- The fence detection is a regex, not a Markdown parser; it requires the common
  `^```diff` opener and an own-line close, matching what the card template writes.

## Migration Plan

No migration. Land the regression red, add the exclusion, re-run the checks lane and the
install-guidance cards (which motivated it), and archive.
