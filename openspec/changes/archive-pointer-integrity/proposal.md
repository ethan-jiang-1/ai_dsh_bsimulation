# Proposal: archive-pointer-integrity

## Why

Eight Markdown pointers in `_backlog/_archive/` were written for the card's
pre-move depth. From `_backlog/_archive/bugs/`, three cards link
`../issues/2026-11-12-exploratory-run-settings.md`, which resolves to
`_backlog/_archive/issues/...` rather than the live card. The same class leaves
five `../research/...` pointers in two archived issue cards. `checkDocsLinks`
reports zero errors because it deliberately skips the archive, so the pointers
are invisible.

Contract: `_backlog/AGENTS.md` defines the archive move; a card's source link
should still point at its live card. The archive exemption is right for
historical test/source paths, but it also hides live-card pointer rot.

Source card: [`BUG-083`](../../../_backlog/bugs/BUG-083-archive-links-broken-after-move.md).

## 可观察断言

- 入口: `pnpm verify` / `node --test tests/checks/repo-gates.test.mjs` on a tree with an archived card pointing at `../issues/<live-card>.md`.
- 看到: the gate rejects the stale pointer with the card and the correct live target; a correct `../../issues/...` pointer and an archived card's historical `tests/...` inline path stay green.
- 反例: remove the archive pointer pass; the new repo-gates test goes red with `expected false to equal true` (no error for the stale card).

## What Changes

- `checks/gates/docs-links.mjs` gains a link-only archive pass scoped to
  `../issues|bugs|research/...` targets: a broken target that resolves from the
  card's pre-move location (and has a live counterpart) is a stale archive
  pointer. Historical source/test Markdown links and inline paths stay exempt.
- The eight stale pointers get one more `../`: three `../issues` links in
  `BUG-014`/`BUG-022`/`BUG-025`, and five `../research` links in
  `2026-11-14-governance-and-grammar-ratchet` and
  `2026-11-15-lib-group-vocabulary`.
- `_backlog/AGENTS.md` states the link-only archive rule and the historical
  test/source exemption.
- 明确不做：rewriting the archive's 183 old-depth source/test links, checking
  `openspec/changes/archive/`, or changing the live `docs-links` behavior.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: a gate's archive-pointer rule; no product spec delta.

## Impact

- Owner files: `checks/gates/docs-links.mjs`, `tests/checks/repo-gates.test.mjs`, `_backlog/AGENTS.md`, `_backlog/_archive/bugs/BUG-014-h0-bind-needs-working-directory.md`, `_backlog/_archive/bugs/BUG-022-session-binding-steals-run.md`, `_backlog/_archive/bugs/BUG-025-settings-locale-retry-after-unmount.md`, `_backlog/_archive/issues/2026-11-14-governance-and-grammar-ratchet.md`, `_backlog/_archive/issues/2026-11-15-lib-group-vocabulary.md`.
- Compatibility: live `docs-links` behavior is unchanged; the eight pointers
  resolve after the fix; historical source/test links are not touched.
- Acceptance: the new repo-gates test is red first; `pnpm verify:fast`,
  `pnpm test:checks`, and `prove-red` for BUG-083.

## Decomposition

- source_issue: `BUG-083-archive-links-broken-after-move`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one archive-pointer predicate and one set of stale pointers.
- not_split_because: the check and the eight fixes are the same move/pointer rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the link-only archive pass in `checks/gates/docs-links.mjs`
- seam: gate
- bounded question: Which archived relative links are live-card pointers that broke in a card move?
- adjacent contracts: the live `docs-links` inline-path check, the archive's historical test/source links, `_backlog/AGENTS.md`.
- evidence seam: `tests/checks/repo-gates.test.mjs` with a stale issue pointer, a stale research pointer, a correct pointer, and a historical inline path.
- not in scope: rewriting the archive's source/test links, `openspec/changes/archive/`, live docs-links behavior.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the archive pointer pass in `checks/gates/docs-links.mjs`
- discovery entry: `pnpm verify` / `node --test tests/checks/repo-gates.test.mjs`
- earliest capture layer: the docs-links gate
