# Proposal: frozen-example-scope

## Why

The `surface` gate's redirect ledger checks the frozen layer: a backticked path under a
face root (`checks/`, `probes/`, `tools/`, `dev/`) that no longer exists needs a redirect
row. That is right for a retired path, and wrong for an **example**: a card or archived
change that quotes a synthetic path — a probe directory it just invented, a wrong-target
sample — never named a path the tree had, so there is no "where it went" to record.

The rule currently treats both the same. The only escape is `OLDER_DRIFT`, a list of
"retired by an earlier era" real paths, which is not what a synthetic example is. This
landing hit it: after archiving `BUG-098`, the card's synthetic probe path turned the gate
red, and the only fixes were to rewrite the frozen card or to pollute `OLDER_DRIFT`. The
`docs/surface-redirects.md` prose already says the ledger is "where a retired path went";
a path that never existed has no `went`.

Issue: [`2026-11-17-frozen-example-path-scope`](../../../_backlog/issues/2026-11-17-frozen-example-path-scope.md)
(its Change map names this change).

## 可观察断言

- 入口: `pnpm verify` (`surface`) and `pnpm test:checks`.
- 看到: a frozen record quoting a path that was never tracked is accepted as an example;
  a path that was tracked and then deleted still requires a redirect row; a tree without
  `.git` keeps today's behavior (an unresolved, uncovered token is red).
- 反例: restore the existence-only coverage predicate; the named regression's second
  half (a tracked path that moved) still passes, but the first half (a synthetic path)
  goes red again — the falsifier is the first assertion.

## What Changes

- `checks/gates/surface.mjs`: the frozen-token coverage check asks git history whether
  the path was ever tracked (`git log --all -- <path>`, one call per unresolved token);
  a never-tracked token is skipped, a tracked-and-gone token still needs a row. Without
  `.git` the claim stands (the fixture/offline behavior is unchanged).
- `docs/surface-redirects.md`: state the rule where a reader meets it — the ledger owns
  paths the tree had; an example path is not a claim, and a synthetic path needs no row.
- Tests: one regression with a git fixture (synthetic skipped, tracked-and-gone red) and
  the existing no-git fixtures keep their coverage errors.
- 明确不做：dropping the `OLDER_DRIFT` list (it still owns earlier-era real paths that
  this history predates), rewriting frozen records, or scanning fenced blocks differently.

## Capabilities

### New Capabilities

- none: repository tooling; no product capability changes.

### Modified Capabilities

- none: the ledger's coverage rule already says "a retired path"; this makes it ask
  whether the path was ever tracked (`skip_specs`: gate, docs, tests).

## Impact

- Owner files: `checks/gates/surface.mjs`, `docs/surface-redirects.md`,
  `tests/checks/gates/surface.test.mjs`, `checks/test/suite-census.json`.
- Compatibility: every current frozen token keeps its verdict (each either exists, has a
  row, or is in `OLDER_DRIFT`); a never-tracked token stops being an error; the no-git
  fixtures keep their errors; `RETIRED_PREFIXES`, identity, and existence checks are
  unchanged.
- Acceptance: the named regression red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-11-17-frozen-example-path-scope`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one predicate (is this token a retired-path claim?) in one owner.
- not_split_because: the history lookup, the no-git fallback, and the ledger prose are one rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `ledgerUseErrors` in `checks/gates/surface.mjs`
- seam: gate
- bounded question: When is a frozen path token a retired path that needs a redirect row?
- adjacent contracts: `OLDER_DRIFT`, the frozen-layer exemptions, the redirect identity rule.
- evidence seam: `tests/checks/gates/surface.test.mjs` with a git-initialized fixture.
- not in scope: removing `OLDER_DRIFT`, rewriting frozen records, or git-rename verification.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the frozen-token coverage predicate in `checks/gates/surface.mjs`
- discovery entry: `pnpm verify` (`surface`) and `pnpm test:checks`
- earliest capture layer: the coverage predicate's history check
