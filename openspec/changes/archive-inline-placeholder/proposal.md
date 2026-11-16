# Proposal: archive-inline-placeholder

## Why

The archive inline card-pointer pass added with BUG-091 matches any
`_backlog/...` token, including a placeholder such as `` `_backlog/issues/...` ``.
The token is not a pointer, but the pass reports it as a missing card:
`archive inline card pointer _backlog/issues/... does not resolve`. The two
current instances were removed from the archived cards as a landing cleanup;
the predicate still false-positives on a placeholder in a future card
([`BUG-094`](../../../_backlog/bugs/BUG-094-archive-inline-placeholder.md)).

Contract: `_backlog/AGENTS.md` says archived cards keep their card pointers
resolving; an ellipsis placeholder is not a pointer.

## 可观察断言

- 入口: `node --test tests/checks/repo-gates.test.mjs` / `pnpm verify` with an archived issue/bug card containing `` `_backlog/issues/...` ``.
- 看到: the placeholder is skipped; a real missing _backlog/issues/gone.md still reports; a followed archived target and historical `tests/...` paths stay green.
- 反例: remove the `...` skip; the new placeholder case goes red.

## What Changes

- The archive inline pass skips a token containing `...` (in addition to `<`,
  `*`, and `{{`).
- `tests/checks/repo-gates.test.mjs` adds `an archive inline placeholder is not a card pointer`;
  `_backlog/AGENTS.md` states that a placeholder is not a pointer.
- 明确不做：changing the real-pointer predicate, the Markdown `../_archive`
  shape, live inline checks, or historical archive paths.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: the archive-pointer rule already exists; this narrows placeholder
  classification.

## Impact

- Owner files: `checks/gates/docs-links.mjs`, `tests/checks/repo-gates.test.mjs`, `_backlog/AGENTS.md`, `checks/test/suite-census.json`.
- Compatibility: real missing and followed card pointers keep their verdicts;
  only an ellipsis placeholder stops being an error.
- Acceptance: the new repo-gates case is red first; `pnpm test:checks`,
  `pnpm openspec:check`, and `prove-red` for BUG-094.

## Decomposition

- source_issue: `BUG-094-archive-inline-placeholder`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one placeholder predicate and one gate pass.
- not_split_because: the skip is the same inline pass that BUG-091 added.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the inline skip in `archivePointerErrors` in `checks/gates/docs-links.mjs`
- seam: gate
- bounded question: Is an ellipsis token a card pointer or a placeholder?
- adjacent contracts: the real missing pointer, the followed archive target, historical `tests/...` paths.
- evidence seam: `tests/checks/repo-gates.test.mjs` temp archive with an ellipsis token.
- not in scope: changing the real-pointer or Markdown predicates, live inline checks.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the archive inline pass in `checks/gates/docs-links.mjs`
- discovery entry: `pnpm verify` / `node --test tests/checks/repo-gates.test.mjs`
- earliest capture layer: the docs-links archive pass
