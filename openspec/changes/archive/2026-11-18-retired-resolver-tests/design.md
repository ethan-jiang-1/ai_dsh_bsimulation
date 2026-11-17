# Design

## Context

A contract change updates its product code, its new regressions, and the manual. Tests
elsewhere that assert the old behavior are only found by running the lane; the fast gate
runs no tests, and the resolver e2e was the only file the review checked.

## Goals / Non-Goals

- Goal: every test asserts the current resolver contract.
- Goal: the repo-fallback test becomes a positive assertion of the refusal, not a deletion.
- Non-goal: change the resolver or re-open `run-cli-identity`.
- Non-goal: make `verify:fast` run tests.

## Decisions

1. **Assert the refusal, not just its absence.** The `.ts` case uses `assert.throws` with
   the message's key phrase; the repo-shaped case asserts exit 127, no `packages/bizsim-pack`
   in the output, and the install guidance. A test that only deleted the old expectation
   would pass on a resolver that silently resolves nothing.
2. **Rename the second test.** Its name is the claim: a repository-shaped pack above the
   workspace is not a branch. The fixture keeps the symlink — that is the point.
3. **No new fixture helpers.** Both files already build their own trees.

## Alternatives

- **Drop the tests.** Rejected: they cover real resolver paths (a `.ts` argument, a
  checkout-shaped workspace) that other tests do not.
- **Move them to the resolver e2e.** Rejected: each belongs to its lane and module.

## Risks / Trade-offs

- The `.ts` assertion pins the message phrase; a future wording change updates one line.
- The repo-shaped case now proves the *negative*; the positive (installed pack) is covered
  by the resolver e2e and fresh-start.

## Migration Plan

No migration. Fix the two tests, run `pnpm test`, archive with the card.
