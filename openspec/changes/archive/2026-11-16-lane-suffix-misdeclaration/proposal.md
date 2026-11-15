# Proposal: lane-suffix-misdeclaration

## Why

Renaming `tests/lib/method/md.spec.mjs` to `md.e2e.mjs` moves it from the cheap
in-process lane to the expensive process lane, even though the suite never
spawns a child process. `misdeclaration` returns `null` for every lane except
`spec` and `checks`; `spawnsProcess` only polices spec files. The suite set and
`--list` output change with no gate red.

Contract: `docs/testing.md` defines the e2e lane as "spawns the product";
`checks/test/lanes.mjs` is the lane grammar. An e2e suite that never starts a
child process is a misdeclaration, the reverse of the spec rule.

Source card: [`BUG-080`](../../../_backlog/bugs/BUG-080-lane-suffix-silent-change.md).

## 可观察断言

- 入口: `node checks/test/run.mjs --list` after renaming a non-spawning `.spec.mjs` to `.e2e.mjs`, and `node --test tests/checks/suite-discovery.test.mjs`.
- 看到: `--list` exits non-zero naming the file and "does not spawn the product"; a real spawning `.e2e.mjs` stays green; the checks lane rule and every current e2e suite are unchanged.
- 反例: remove the e2e branch from `misdeclaration`; the new lane test goes red with `null` instead of the reason.

## What Changes

- `misdeclaration` strips comments and requires `spawnsProcess` for an `e2e`
  suite, returning `does not spawn the product` when it never spawns.
- The runner's grammar-broken message names the reverse rule.
- `docs/testing.md` states that an e2e suite must spawn, the reverse of the spec
  rule.
- 明确不做：changing lane suffixes, the checks lane rule, the suite set, or any
  current e2e suite.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: the lane definitions already say the e2e lane spawns the product.

## Impact

- Owner files: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `tests/checks/suite-discovery.test.mjs`, `docs/testing.md`.
- Compatibility: a spawning e2e suite, a spec suite, and a checks suite keep
  their verdicts; only a non-spawning e2e suite becomes a misdeclaration.
- Acceptance: the new lane test is red first; `pnpm test:checks`,
  `pnpm test:spec`, and `prove-red` for BUG-080.

## Decomposition

- source_issue: `BUG-080-lane-suffix-silent-change`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one lane predicate and one suffix rule.
- not_split_because: the e2e rule and the spec rule are the same spawning predicate.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `misdeclaration` in `checks/test/lanes.mjs`
- seam: gate
- bounded question: Does a `.e2e.mjs` suite actually start the product?
- adjacent contracts: the lane suffix grammar, the checks suffix rule, `--list`/`laneViolations`.
- evidence seam: `tests/checks/suite-discovery.test.mjs` unit cases plus `--list` on the live tree.
- not in scope: changing the suite set, the lane suffixes, or any actual e2e suite.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `misdeclaration` in `checks/test/lanes.mjs`
- discovery entry: `node checks/test/run.mjs --list` and `node --test tests/checks/suite-discovery.test.mjs`
- earliest capture layer: the lane grammar before the runner selects a lane
