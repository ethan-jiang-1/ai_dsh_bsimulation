# Proposal: archive-pointer-completeness

## Why

The archive pointer fix from BUG-083 covers one Markdown shape. Two card-pointer
shapes still rot silently:

- a pointer written as `../_archive/issues/...` is skipped because the predicate
  only matches `../issues|bugs|research/`, even though from the card's pre-move
  home it resolves to the archived issue
  ([`BUG-089`](../../../_backlog/bugs/BUG-089-archive-pointer-double-archive.md));
- inline code pointers such as `_backlog/issues/<card>` or
  `_backlog/bugs/<card>` in archived cards are never resolved, because the
  archive skips the inline check and `archivePointerErrors` only parses Markdown
  links
  ([`BUG-091`](../../../_backlog/bugs/BUG-091-archive-inline-card-pointers.md)).

Both are one contract: an archived card's card pointer must resolve regardless
of syntax, and a pointer to an archived target follows the target to
`_backlog/_archive/...`. Historical inline test/source paths stay exempt.

## 可观察断言

- 入口: `pnpm verify` / `node --test tests/checks/repo-gates.test.mjs` with an archived card pointing at `../_archive/issues/...`, or an inline `_backlog/issues/<archived-card>`.
- 看到: both are reported with the card and the stale/live target; a correct `../issues`/`../../...` pointer, an inline pointer that follows its archive target, and a historical `tests/...` inline path stay green.
- 反例: drop `_archive` from the Markdown predicate or remove the inline archive pass; the corresponding named test goes red.

## What Changes

- `archivePointerErrors` accepts `issues|bugs|research|_archive` as the first
  pool segment and still resolves the pre-move home; the 14 stale `../_archive`
  pointers across nine archived issue/bug cards are corrected to `../<pool>/...`.
- A new archive inline pass resolves `_backlog/(issues|bugs|_archive/(issues|bugs))/...`
  card pointers in archived issue/bug cards: the literal path or its
  `_backlog/_archive/...` counterpart must exist; research materials and
  historical inline `tests/...` paths stay exempt.
- `tests/checks/repo-gates.test.mjs` gains one test per shape; `_backlog/AGENTS.md`
  states the syntax-independent archive pointer rule.
- 明确不做：rewriting historical source/test links, scanning
  `openspec/changes/archive/`, or changing live inline checks.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: the archive-pointer rule already exists; this restores its coverage.

## Impact

- Owner files: `checks/gates/docs-links.mjs`, `tests/checks/repo-gates.test.mjs`, `_backlog/AGENTS.md`, `_backlog/_archive/bugs/BUG-015-h0-run-language-not-following-ui.md`, `_backlog/_archive/bugs/BUG-021-run-settings-entry-label-static.md`, `_backlog/_archive/bugs/BUG-051-utc-date-in-cards.md`, `_backlog/_archive/issues/2026-10-23-cockpit-v2-decision-surface.md`, `_backlog/_archive/issues/2026-10-23-cockpit-projection-ui.md`, `_backlog/_archive/issues/2026-11-13-unrun-proof-closeout.md`, `_backlog/_archive/issues/2026-11-14-decision-ledger-routing.md`, `_backlog/_archive/issues/2026-11-14-governance-and-grammar-ratchet.md`, `_backlog/_archive/issues/2026-11-15-test-tree-carrier-migration.md`, `checks/test/suite-census.json`.
- Compatibility: the BUG-083 Markdown shapes and the historical-test exemption
  keep their verdicts; only the `../_archive` and inline card-pointer shapes
  become visible.
- Acceptance: the two new tests are red first; `pnpm test:checks`,
  `pnpm verify:fast`, and `prove-red` for BUG-089 and BUG-091.

## Decomposition

- source_issue: `BUG-089-archive-pointer-double-archive`
- change_count: 1
- this_change: none
- carried_issues: `BUG-091-archive-inline-card-pointers`
- why_this_many: one archive card-pointer contract, two syntaxes.
- not_split_because: both are the same gate pass and the same
  `_backlog/AGENTS.md` rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `archivePointerErrors` and the archive inline pass in `checks/gates/docs-links.mjs`
- seam: gate
- bounded question: Does an archived card pointer resolve regardless of Markdown or inline syntax, and follow an archived target?
- adjacent contracts: the BUG-083 pre-move-depth rule, the historical inline test exemption, `_backlog/AGENTS.md`.
- evidence seam: `tests/checks/repo-gates.test.mjs` with a stale `../_archive`, a followed inline target, and a historical inline test path.
- not in scope: rewriting archive history, `openspec/changes/archive/`, live inline checks.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/docs-links.mjs`
- discovery entry: `pnpm verify` / `node --test tests/checks/repo-gates.test.mjs`
- earliest capture layer: the docs-links archive pass
