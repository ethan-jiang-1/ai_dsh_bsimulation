# Proposal: retired-resolver-tests

## Why

`run-cli-identity` retired three behaviors: the repository fallback, the `.ts` →
`tsx/esm` launch, and the `BSIM_PACK` label for a profile-discovered pack. The resolver
e2e was updated; the full `pnpm test` lane found two more tests that assert the retired
behavior:

- `tests/cli/env.spec.mjs :: dshInvocation distinguishes ts, mjs, and a bare command` —
  expects `{ file: node, args: ['--import','tsx/esm', …] }` for a `.ts` path, but
  `dshInvocation` now throws the actionable refusal.
- `tests/lib/case/portability.e2e.mjs :: the run-local resolver finds the repo pack three
  levels up` — plants a `packages/bizsim-pack` symlink and expects both resolvers to use
  it; they now refuse (BUG-112's fix).

`pnpm verify:fast` does not run tests, so the fast gate could not see it.

Card: [`BUG-119`](../../../_backlog/bugs/BUG-119-retired-resolver-tests.md).

## 可观察断言

- 入口: `pnpm test` (spec and e2e lanes).
- 看到: `.ts` is refused with the guidance; a checkout-shaped tree resolves nothing and
  both resolvers exit 127 naming the install action; the rest of `pnpm test` is green.
- 反例: restore the old assertions; the two named tests go red again.

## What Changes

- `tests/cli/env.spec.mjs`: the `.ts` case asserts the refusal and its message; `.mjs` and
  a bare command keep their assertions.
- `tests/lib/case/portability.e2e.mjs`: the repo-fallback case becomes "a repository-shaped
  pack above the workspace is not a resolver branch" and asserts exit 127 + the guidance
  from both resolvers.
- No product code changes; the change is test lag from a landed contract.
- 明确不做：reopening `run-cli-identity`, relaxing the contract, or changing the resolver.

## Capabilities

### New Capabilities

- none: tests only.

### Modified Capabilities

- none: the contract landed with `run-cli-identity`; this change makes the tests say it
  (`skip_specs`: two test files).

## Impact

- Owner files: `tests/cli/env.spec.mjs`, `tests/lib/case/portability.e2e.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: no product behavior changes; the two tests now assert the contract the
  resolver already implements.
- Acceptance: both tests red before the edit (they fail today), green after; full
  `pnpm test`.

## Decomposition

- source_issue: `BUG-119-retired-resolver-tests`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: two stale assertions from one retired contract.
- not_split_because: one test-lag fix; splitting changes nothing.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the two test files
- seam: state
- bounded question: Which tests still claim the retired resolver branches?
- adjacent contracts: the run-protocol requirement and the resolver e2e.
- evidence seam: the two tests themselves, plus the full `pnpm test` lane.
- not in scope: the resolver, the contract, or the fast gate's scope.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the two test files
- discovery entry: `pnpm test`
- earliest capture layer: the assertion
