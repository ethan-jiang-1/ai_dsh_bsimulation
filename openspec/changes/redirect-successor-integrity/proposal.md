# Proposal: redirect-successor-integrity

## Why

`docs/surface-redirects.md` is the bridge from a retired path to its current product.
The gate checks that the target exists and, for a renamed file, that some `pnpm <script>`
is defined — but the target need not be the product:

- a **directory row** passes with any existing directory: `| dev/ | tools/ |` is green,
  though `tools/` is a face root, not where `dev/` went (`tools/dev/`);
- a **renamed file row** passes with any defined script: `market-index.mjs` →
  `…/export-dist.mjs retired; use \`pnpm test\`` is green, though `pnpm test` does not run
  the successor.

One rule: **a redirect row names the current product** — a directory row lands on a
declared surface group, and a renamed file row names a `pnpm` script whose static import
closure actually runs the target. Cards:
[`BUG-127`](../../../_backlog/bugs/BUG-127-surface-redirect-directory.md) (primary),
[`BUG-128`](../../../_backlog/bugs/BUG-128-surface-redirect-script.md).

## 可观察断言

- 入口: `pnpm verify` (`surface`) and `pnpm test:checks`.
- 看到: a directory row whose target is not a declared group (e.g. a face root) fails;
  a renamed file row whose script does not run the target fails; every current row and the
  same-basename file rows stay green.
- 反例: restore the existence-only check; both named regressions go red.

## What Changes

- `checks/gates/surface.mjs`: `checkSurface` passes the declared groups into the redirect
  check; a directory row's target must be a group directory (or under one); a renamed file
  row's script is resolved through `package.json`'s command and a static-import closure
  that must include the target.
- `tests/checks/gates/surface.test.mjs`: the fixture's directory rows land on a declared
  group; one renamed-row fixture with a real successor; two regressions.
- 明确不做：changing the ledger's rows, the retired-prefix list, the frozen-layer scan, or
  the same-basename rule.

## Capabilities

### New Capabilities

- none: it sharpens the surface gate's existing redirect rule.

### Modified Capabilities

- none: the surface contract already says a redirect names the product
  ([surface-contract](../../../docs/surface-contract.md)); this makes the detector say it
  (`skip_specs`: the gate, its fixture, and tests).

## Impact

- Owner files: `checks/gates/surface.mjs`, `tests/checks/gates/surface.test.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every current redirect row stays green (all directory targets are
  declared groups; the one renamed row's `openspec:check` reaches `archive-status.mjs`);
  same-basename file rows and the frozen-reference scan are unchanged.
- Acceptance: both regressions red before the change and green after; `pnpm test:checks`,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-127-surface-redirect-directory`
- change_count: 1
- this_change: none
- carried_issues: `BUG-128-surface-redirect-script`
- why_this_many: one "names the product" rule for the two row kinds.
- not_split_because: both live in `redirectTargetErrors` and share the groups/scripts
  inputs; splitting would copy the resolver twice.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `redirectTargetErrors` in `checks/gates/surface.mjs`
- seam: gate
- bounded question: What may a redirect row's target be?
- adjacent contracts: the contract's group table, `package.json` scripts, the retired
  prefix list, the frozen-reference scan.
- evidence seam: the surface fixture with a wrong directory target and a wrong script.
- not in scope: the ledger's rows, the prefix list, or the same-basename rule.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `redirectTargetErrors` in `checks/gates/surface.mjs`
- discovery entry: `pnpm verify` (surface)
- earliest capture layer: the redirect row's target
