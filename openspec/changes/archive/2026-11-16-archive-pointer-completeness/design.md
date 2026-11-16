# Design

## Context

`archivePointerErrors` walks `_backlog/_archive/**` Markdown links, filters
`^\.\./(issues|bugs|research)/`, and flags a broken target whose pre-move home
resolves. It does not see `../_archive/...`, and it ignores inline code. The
archive is skipped by the live inline check. Two rot shapes therefore survive.

## Goals / Non-Goals

Goals: an archived card's card pointer resolves in both Markdown and inline
syntax; an archived target is followed. Non-goals: rewriting historical source/
test links, scanning `openspec/changes/archive/`, or changing live inline checks.

## Decisions

1. **Include `_archive` in the Markdown predicate.** The first segment may be
   `issues|bugs|research|_archive`; the pre-move resolution still decides whether
   the pointer was written one `../` short. The three reported pointers are
   corrected to `../issues`.
2. **Add an archive inline card-pointer pass.** For `_backlog/(issues|bugs|_archive/(issues|bugs))/...`
   tokens in archived issue/bug cards, accept the literal path or, for a
   live-card path, its `_backlog/_archive/...` counterpart. If neither exists,
   report the card and the token. Research materials and historical `tests/...`
   inline paths stay exempt.
3. **Keep one archive walk.** The Markdown and inline checks share the same
   `_backlog/_archive` file list; the live loop still skips the archive.
4. **Do not rewrite history.** Only the three `../_archive` pointers need a
   correction; the inline examples are accepted by following the archive target.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-089 | `../_archive/issues/...` in an archived card | predicate skips it; `docs-links` reports 0 | `tests/checks/repo-gates.test.mjs` :: `a stale ../_archive pointer is reported` |
| BUG-091 | inline `_backlog/issues/<archived-card>` | never checked | `tests/checks/repo-gates.test.mjs` :: `an archive inline card pointer follows its archived target` |

## Alternatives

- **Require every inline pointer to be rewritten literally** (lost): the card
  says a pointer to an archived target follows the target; following keeps the
  source card's provenance readable.
- **Check every inline path in the archive** (lost): 183 historical test/source
  paths are era evidence, not live pointers.
- **Only add `_archive` to the Markdown predicate** (lost): it leaves the inline
  shape unchecked, which is the second card.

## Risks / Trade-offs

- A live-card inline pointer is accepted when the archive counterpart exists,
  even if the source still says the live path; the checker follows, it does not
  rewrite. A future cleanup can update the pointer.
- A token with a `<placeholder>` or a URL is skipped, as in the live checks.

## Migration Plan

No data migration. The three Markdown pointers are corrected; no other archive
text is edited.
