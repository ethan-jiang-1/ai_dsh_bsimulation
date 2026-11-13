# Design

## Context

`checkCardShape` grades live cards; archived cards are history. Bug cards require
`症状/根因/复现/修好判据/修复关联`, and `修就绪`+ need content in `根因` and
`修好判据`. Nothing asks which check should have failed, and nothing validates a
regression asset. The three recurrences (doctor, init ordering, coverage scope)
each got a fix and a test, but the next card was free to repeat the pattern.

## Goals / Non-Goals

**Goals.** A space that makes "which check should have been red?" unavoidable for
P0/P1; a fix that must name a regression that exists; a red-capable gate; no
rewrite of history.

**Non-Goals.** Backfilling 36 archived cards; enforcing P2; adding new tests for
the three recurrences (their fixes already added them); a postmortem layer.

## Decisions

**D1. Date gate, not all cards.** The convention applies to cards opened from
2026-11-13 (`fm.opened >= '2026-11-13'`). Older cards keep their old shape;
archived cards are not re-graded. This avoids a 36-card rewrite and keeps the
ledger's history honest.

**D2. The question is required, the content is P0/P1.** Every new bug card has
the section (the template ships it); only P0/P1 must fill it at `修就绪` and
`已落修`. P2 can write `none: ...`; the review, not the gate, decides whether
that is true.

**D3. The regression is named and checked at `已落修`.** The line is
`- 永久回归: <file> :: <title>`, the same grammar as `spec-trace`; the gate
checks the file exists and contains the title (a substring, matching the
spec-trace guard's limit). `direct: <reason>` is the declared escape for a fix
whose regression lives outside the test corpus; an empty reason fails.

**D4. `已落修`, not `修就绪`, for the asset.** At `修就绪` the fix has not
landed, so the asset may not exist yet; the question is still required. At
`已落修` the fix and its regression are in the tree, so the path and title can be
checked. The card archives only after review, so the gate sees it first.

**D5. The three recurrences are cited, not duplicated.** Their fixes already
added: `tests/cli/setup.e2e.mjs` (doctor), `tests/cli/case-creation.e2e.mjs ::
init refuses an invalid question before creating a run set`, and
`tests/lib/gates/posture.spec.mjs`. Adding a second test would be noise; the gap
was the question, not the assertion.

## Alternatives

- **A prose reminder in `_backlog/AGENTS.md`.** Rejected: the research's
  why-bugs-escape material shows reminders are read and forgotten; a space and a
  red gate are the enforceable versions.
- **Enforce for every bug.** Rejected: P2 fixes are small and often covered by a
  higher layer; requiring the full ritual would slow them without adding
  discrimination.
- **Backfill history.** Rejected: archived cards are not re-graded, and rewriting
  them would be a second, invisible cost.
- **A separate postmortem directory.** Rejected: `AGENTS.md` says no notes layer;
  the card is the carrier.

## Risks / Trade-offs

- **The field becomes an essay.** Mitigated by the required `file :: title` asset
  at `已落修` (it has to exist) and by review sampling; a prose field alone would
  be gameable.
- **A test rename breaks the line.** The title check fails loudly; the naming
  change just showed how often test paths move, so the gate is the safety net.
- **`direct:` becomes the default.** The reason is required; a reviewer can
  reject it, and the sampling should watch the ratio.
- **Old cards remain exempt.** That is the transition cost; the three recent
  recurrences are cited, and every new P0/P1 is covered.

## Migration Plan

1. Template + gate + tests land together.
2. `_backlog/AGENTS.md` gains one line.
3. Existing cards are untouched; the next new P0/P1 card exercises the field.
4. Rollback removes the section check; no product state.
