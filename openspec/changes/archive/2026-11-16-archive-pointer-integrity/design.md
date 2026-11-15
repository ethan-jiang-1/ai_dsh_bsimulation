# Design

## Context

`checkDocsLinks` skips `_backlog/_archive/` so an archived change's historical
test paths are not held to today's tree. That exemption also hides a link a card
inherited from its pre-move depth: a card moved from `_backlog/bugs/` to
`_backlog/_archive/bugs/` and a link written as `../issues/<live>.md` now
resolves to `_backlog/_archive/issues/...`. The same class appears in research
links. There are 183 old-depth Markdown links to source/test files as well; they
are historical addresses, not card pointers, and must not be rewritten.

## Goals / Non-Goals

Goals: catch a broken archived link whose target is a live card-pool path when
the link resolves from the card's pre-move location. Non-goals: re-check the
archive's source/test links, change the live docs-links behavior, or scan
`openspec/changes/archive/`.

## Decisions

1. **Scan the archive for card-pool links only.** The pass considers a Markdown
   target matching `^\.\./(issues|bugs|research)/`. Other links (source, tests,
   docs, `_archive/...`) are historical and stay exempt.
2. **Use the pre-move location as the oracle.** A broken link is stale when the
   same relative target resolves from `_backlog/<pool>/<card>.md` (the card's
   location before `_archive/` was inserted) and the live target exists. This
   distinguishes a depth mistake from a target that has genuinely disappeared.
3. **Report the card and the live target.** The error names the archived file,
   the raw target, and the resolved live target so a reader can add one `../`.
4. **Fix the eight pointers, not the 183.** The source/test links are history;
   the card-pool pointers are live references that should resolve.

## Alternatives

- **Check every Markdown link in the archive** (lost): 337 broken historical
  links, most to moved test/source paths; the fix would rewrite history and
  still not distinguish a card pointer from a dead test address.
- **Check only the exact three reported paths** (lost): the same move hit the
  five research pointers, and the next move would hit another.
- **Scan `openspec/changes/archive/` too** (lost): the change archive's links
  are era evidence; the intent ledger's card pointers are the contract this card
  names.

## Risks / Trade-offs

- A `../issues/...` link that intentionally points at `_backlog/_archive/issues`
  and resolves is left alone; only broken ones with a live counterpart are
  flagged.
- A live card that is later archived moves again; the archived source's
  `../../` pointer is outside this old-depth `../` pass, so that later move
  needs a new check or a manual update.

## Migration Plan

No data migration. The eight pointers are corrected; no runtime or case data is
touched.
