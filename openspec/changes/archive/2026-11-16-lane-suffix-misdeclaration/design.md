# Design

## Context

`assignLane` reads the suffix, so renaming a suite changes its lane by
construction. `misdeclaration` catches a spec that spawns and a checks suite
with the wrong suffix, but an `.e2e.mjs` suite that never spawns is legal. The
live tree has 48 e2e suites and every one spawns, so the reverse rule is safe to
add.

## Goals / Non-Goals

Goals: reject an e2e suite that never starts a child process, with the file and
reason. Non-goals: changing suffixes, the checks rule, the suite set, or any
current e2e suite.

## Decisions

1. **Reuse `spawnsProcess`.** Strip comments, then require the existing
   `SPAWN_DOOR` / `CHILD_PROCESS` predicate for `.e2e.mjs`; the same predicate
   already rejects a spawning spec.
2. **Return a distinct reason.** `does not spawn the product` names the reverse
   rule, so a reader knows this is not a suffix typo.
3. **Keep the runner message in sync.** The grammar-broken message names the
   new condition; the exit path is unchanged.
4. **Do not rename any suite.** The live tree already satisfies the rule; a
   suite that does not is a misdeclaration to fix at the call site.

## Alternatives

- **Census only** (lost): a lane-set census catches a set delta but not a
  per-file predicate; BUG-079 is the baseline, this is the grammar.
- **Detect a lane rename by diffing git** (lost): the grammar should reject the
  misdeclaration itself, not require a history comparison.
- **Require e2e to import `child_process` directly** (lost): the helper door
  (`bsim`, `initViaCli`, ...) is how the suites actually spawn; the shared
  predicate already knows it.

## Risks / Trade-offs

- A future e2e suite that spawns through a helper not in `SPAWN_DOOR` is
  flagged; extend the predicate or use a direct child process.
- A suite that spawns only conditionally is treated as spawning if the source
  contains a door, the same optimistic rule the spec check uses.

## Migration Plan

No migration. All current e2e suites pass; only a non-spawning rename would be
refused.
