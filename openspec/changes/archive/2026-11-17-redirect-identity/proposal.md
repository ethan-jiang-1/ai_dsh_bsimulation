# Proposal: redirect-identity

## Why

`docs/surface-redirects.md` is a lookup table: "read the old path, look it up,
open the new one". Its gate (`surface.mjs::redirectErrors`) checked two things — the
retired path is gone, the target exists — and called that "where it went". So any
existing path satisfied it:

- `dev/` (a directory) could redirect to `tools/README.md` (a file) and stay green;
- a file row could point at a different file;
- and the live table already carries the consequence: `tools/openspec/<status-audit>.mjs`
  was a shebang CLI, and its row points at `checks/gates/archive-status.mjs`, which
  says in its own header "it has no CLI of its own" — a reader following the table gets
  a module they cannot run, not the retired entry's current product.

So the card's claim is exact: the ledger promises *identity*, the gate implemented
*existence*. The repair keeps the promise the prose already makes and makes the one
legitimate exception — the retired CLI whose work moved into a library plus a command —
declare itself, with the command it now uses named and checked.

Card: [`BUG-101`](../../../_backlog/bugs/BUG-101-surface-redirect-identity.md).

## 可观察断言

- 入口: `pnpm verify` (`surface`) and `pnpm test:checks`.
- 看到: a directory row pointing at a file, or a file row pointing at a different file
  name, is red; a replacement row must say it is retired and name a `pnpm <script>`
  that exists in `package.json`; the live ledger is green and its `status-audit` row
  now tells the reader how to run the audit.
- 反例: point `dev/` at `tools/README.md`; the named surface test goes red.

## What Changes

- `checks/gates/surface.mjs`: a redirect row's target is parsed as a path plus an
  optional note; a directory row's target must be a directory, a file row's target must
  be a file with the same basename, and a row that changes the name must declare
  `retired`/`replaced` and name a `pnpm <script>` that exists.
- `docs/surface-redirects.md`: state the move-vs-replacement rule, and rewrite the
  `status-audit` row as a declared replacement that names `pnpm openspec:check`.
- `tests/checks/gates/surface.test.mjs`: the fixture keeps each row's type and basename;
  one regression for a wrong existing target, one for an undeclared rename, one for a
  replacement that names a dead script.
- 明确不做：git rename-map verification (history-dependent across the two eras and
  content edits — see design), a new ledger column, or changing the prefix agreement.

## Capabilities

### New Capabilities

- none: repository tooling; no product capability changes.

### Modified Capabilities

- none: the ledger's stated semantics ("where a retired path went") already require
  identity; this change implements it (`skip_specs`: gate, docs, tests).

## Impact

- Owner files: `checks/gates/surface.mjs`, `docs/surface-redirects.md`,
  `tests/checks/gates/surface.test.mjs`, `checks/test/suite-census.json`.
- Compatibility: every directory row and every same-name file row keeps its verdict;
  the six `checks/release/*.mjs` library rows still pass (same basename); the
  `status-audit` row becomes an explicit replacement; existence and bidirectional
  prefix checks are unchanged.
- Acceptance: the new regressions are red before the fix and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` for the card.

## Decomposition

- source_issue: `BUG-101-surface-redirect-identity`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one ledger semantics change (a row names the same product) in one owner plus its prose.
- not_split_because: the gate rule and the ledger wording are the same sentence; splitting them would let the table and the check disagree.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `redirectErrors` in `checks/gates/surface.mjs`
- seam: gate
- bounded question: What makes a redirect row point at the retired path's current product rather than at any path that exists?
- adjacent contracts: the exception table's entry/library rows, `RETIRED_PREFIXES` bidirectional agreement, the frozen-layer coverage scan.
- evidence seam: `tests/checks/gates/surface.test.mjs` fixture rows (wrong type, wrong name, declared replacement, dead successor script).
- not in scope: proving content identity through git history, adding a third ledger column, or changing which paths are retired.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `redirectErrors` in `checks/gates/surface.mjs` + the ledger's stated rule
- discovery entry: `pnpm verify` (`surface`) and `pnpm test:checks`
- earliest capture layer: the redirect row's path/note parse
