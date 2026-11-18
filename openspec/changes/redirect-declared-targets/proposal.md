# Proposal: redirect-declared-targets

## Why

A file row that keeps its basename is accepted as "the moved file": the gate compares
`path.basename(from)` with `path.basename(target)` and returns green when they match. A
same-name file in an unrelated directory therefore satisfies the ledger:

```md
| `checks/release/<market-index>.mjs` | `tools/dev/<market-index>.mjs` |
```

`tools/dev/<market-index>.mjs` is not what `checks/release/<market-index>.mjs` became; the
reader following the table lands on a different product. Cards:
[`BUG-136`](../../../_backlog/bugs/BUG-136-surface-same-basename-target.md), and the
earlier family [`BUG-127`](../../../_backlog/_archive/bugs/BUG-127-surface-redirect-directory.md) /
[`BUG-128`](../../../_backlog/_archive/bugs/BUG-128-surface-redirect-script.md).

## 可观察断言

- 入口: `pnpm verify` (`surface`) and `pnpm test:checks`.
- 看到: a same-basename file row whose target is not the declared current product fails
  naming the declared one; every real row and the fixture's declared targets stay green.
- 反例: restore the basename-only branch; the named regression goes red.

## What Changes

- `checks/gates/surface.mjs`: a `RETIRED_TARGETS` map declares the current product for
  every file row that keeps its basename (the gate input mirrors the ledger, like
  `RETIRED_PREFIXES`); the same-basename branch requires the row's target to equal it.
- `tests/checks/gates/surface.test.mjs`: the fixture builds file rows from the map (its
  `tools/release/` group is declared), and one regression plants a same-name fake.
- 明确不做：changing the directory-row rule, the renamed-row script rule, the
  `RETIRED_PREFIXES`/table agreement, or the ledger's rows.

## Capabilities

### New Capabilities

- none: it replaces a basename guess with the gate input's declaration.

### Modified Capabilities

- none: the surface contract already says "names the current product"; the detector now
  knows which product for a same-name row (`skip_specs`: gate, fixture, tests).

## Impact

- Owner files: `checks/gates/surface.mjs`, `tests/checks/gates/surface.test.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every real row stays green (the seven same-basename file rows are the map;
  the one renamed row keeps the script rule); directory rows and the renamed-row checks are
  untouched.
- Acceptance: the regression red before the change and green after; `pnpm test:checks`,
  `pnpm verify:fast`, `prove-red` for the card.

## Decomposition

- source_issue: `BUG-136-surface-same-basename-target`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one missing input (the declared target) for one predicate.
- not_split_because: the map and the same-basename branch are one rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the same-basename branch of `redirectTargetErrors`
- seam: gate
- bounded question: For a row that keeps its name, what is the target allowed to be?
- adjacent contracts: the contract's groups, `RETIRED_PREFIXES`, the ledger's rows.
- evidence seam: the surface fixture with a same-name file planted elsewhere.
- not in scope: directory rows or named differences (their rules already exist).
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `RETIRED_TARGETS` + the same-basename branch in `checks/gates/surface.mjs`
- discovery entry: `pnpm verify` (surface)
- earliest capture layer: the row's target
