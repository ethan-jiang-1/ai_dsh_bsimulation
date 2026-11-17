# Design

## Context

`ledgerUseErrors` walks backticked file/directory tokens in the frozen layer
(`openspec/changes/archive/`, `_backlog/_archive/`). A token that does not exist and no
row covers is an error: the ledger should say where it went. The rule assumes every such
token names a path the tree once had. A frozen record that quotes a **synthetic** path —
a probe fixture, a wrong-target sample — breaks that assumption: there is nothing to
redirect to, and `OLDER_DRIFT` is the wrong channel (it lists real earlier-era paths).

The live case: after `BUG-098` was archived, its synthetic probe path made `pnpm verify`
red. The card was frozen; the fix at the time was a placeholder rewrite, disclosed, and
this issue recorded the gap.

## Goals / Non-Goals

- Goal: a frozen token is a retired-path claim only if the path was ever tracked; an
  example is not a claim.
- Goal: keep the no-history behavior (fixtures, offline copies) unchanged: without
  `.git` the token is still a claim.
- Non-goal: remove `OLDER_DRIFT`. It owns real paths retired before this repository's
  history ("older drift"), which the history check cannot see as tracked.
- Non-goal: rewrite frozen records, or verify a row's `to` against git's rename map.
- Non-goal: change which tokens are scanned (content, line, or fence rules).

## Decisions

1. **Ask git, once per unresolved token.** `git log --all --format=%H -n 1 -- <token>`
   is empty exactly when no commit ever touched that path. It is the mechanical meaning
   of "the tree had this path".
2. **No `.git` → keep the claim.** A fixture or an offline copy cannot answer the
   question, so the gate must not silently accept; the existing tests (temp roots
   without a repository) keep their coverage errors.
3. **`OLDER_DRIFT` stays.** It covers paths retired before the current history (the list
   is about policy, not about existence), so it is not replaced by the history check.
4. **A failed git call keeps the claim.** The gate returns data, never a raw error
   (CHARTER §3); an unreadable history is not evidence that a path never existed.
5. **The ledger prose states the rule** ("the ledger owns paths the tree had") next to
   the coverage paragraph, so a reader knows an example needs no row.

## Alternatives

- **Add each synthetic path to `OLDER_DRIFT`.** Rejected: it turns a policy list into a
  junk drawer and needs a gate edit per example (the current workaround).
- **Skip tokens inside fenced blocks.** Rejected: the triggering token was in prose, and
  a fenced command can still name a dead real path.
- **Require a placeholder convention.** Rejected as the only channel: it makes safety
  depend on the author remembering the angle brackets; it stays a valid style, not a rule.
- **Treat any token under a non-existent parent as an example.** Rejected: a retired
  subtree without a prefix would be missed; git answers the question directly.

## Risks / Trade-offs

- A path that existed only in a force-pushed-away history reads as "never tracked" and is
  accepted. The repository is the history; this is the same limit as any git-based check.
- One `git log` per unresolved frozen token adds process calls; the frozen layer has few,
  and the call is skipped for tokens that exist or are covered.
- In a worktree (`.git` is a file) the check works; `exists` is enough.

## Migration Plan

No migration. Land the regression red (a git fixture), implement the history check, keep
the no-git fixtures green, and close the issue with the change.
