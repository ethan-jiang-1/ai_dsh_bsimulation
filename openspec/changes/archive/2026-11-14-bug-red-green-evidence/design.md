# Design

## Context

The bug lifecycle has five gates, but `已落修` only proves that a `fix` pointer
exists. The issue side already has a landing-evidence guard
(`landingEvidenceErrors`): it requires a system path and collected evidence so a
bookkeeping-only issue cannot land. The bug side lacks the equivalent, and a
green test is accepted even when it was never red.

## Goals / Non-Goals

Goals: make the red→green pair reproducible, make the move refuse a card without
it, and give the reviewer one command to re-run.

Non-goals: re-grade archived cards; prove who ran what (no signed provenance);
run a mutation inside `backlog:move`; change product behavior.

## Decisions

1. **The card stores a reverse patch, not a claim.** `## 红绿证据` carries
   `先红`, `后绿`, `变异`, and a fenced ```diff. The patch is the fix reversed
   and must apply to `HEAD`; it is the machine-readable mutation definition.
2. **`backlog:prove-red <card>` is the detector.** It reads the card's
   `- 永久回归: <file> :: <title>` and the diff, requires a clean code tree,
   creates a detached worktree at `HEAD`, applies the reverse patch, runs the
   named test (must fail with that test name), removes the worktree, then runs
   the same test on the clean tree (must pass). `--keep` leaves the worktree for
   inspection; `--json` is machine output.
3. **The move gate checks shape, not execution.** `guardBugLanded` requires the
   section, the three fields, the diff block, a permanent-regression line, and a
   system path in `修复关联`. The reviewer runs `prove-red`; `已修` requires the
   review note to record `RED`/`GREEN`. The command cannot live inside `move`:
   a move must stay fast/keyless and must work before the fix is committed.
4. **Every severity, not only P0/P1.** The wave's failure included P2 cards. The
   existing P0/P1-only rule was the loophole.
5. **Test-only cards are not fixes.** If the product is already correct, either
   the card is `不修` or the reverse patch removes the product guard the test
   covers; a test with no possible red is a coverage task, not a bug fix.
6. **Every bug is a change; related bugs share one.** `fix: direct` is retired.
   The first bug is the change's `--issue`; the others are `--carried` and each
   card still carries its own red→green evidence. The change archives with the
   primary card; each carried card closes through the idempotent
   `openspec:archive <change> --issue <bug> --close` closeout. This is the
   bugs-to-openspec analogue of the issue change map: fewest changes, split only
   at a root-cause/problem-domain boundary.

## Alternatives

- **A: shape gate + manual re-run** (lost): no reproducible command, so the
  reviewer can still claim a run; the failure that motivated this change was a
  claim.
- **C: split command into a later change** (lost): leaves the loophole open and
  the gate would have nothing to point at.
- **Run the mutation inside `backlog:move`** (lost): moves are used in tests and
  in fast workflows; a worktree+spawn per move is too heavy and requires a
  committed HEAD before `已落修`.
- **Keep `fix: direct`** (lost): it is the bypass that let a batch of cards move
  without an OpenSpec carrier. Test/tooling-only fixes use `skip_specs` instead.
- **Store a `file :: old -> new` literal instead of a diff** (lost): long code
  snippets and escaping make the card unreadable and fragile.

## Risks / Trade-offs

- A reverse patch can rot when the file changes after landing; `prove-red` fails
  loudly and the card is still `已落修` until fixed. Re-generation is a one-line
  `git diff -R`.
- A reviewer can still fake the note; the command makes it cheap to verify and
  the gate makes the shape mandatory. We do not claim signed provenance.
- Worktree creation requires a git repo and a committed fix; this is already the
  change lifecycle's rule. `prove-red` refuses a dirty code path with an
  actionable message.

## Migration Plan

No data migration. New cards use the template; a live `已落修` card created
before this change must add the section before it can close. Archived cards keep
their old shape and are not re-graded; the 2026-11-14 wave's four overclaims were
already corrected by hand.
