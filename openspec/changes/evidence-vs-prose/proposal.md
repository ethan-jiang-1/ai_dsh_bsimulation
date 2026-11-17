# Proposal: evidence-vs-prose

## Why

A card's `## 红绿证据` stores its reverse patch inside a ```diff fence. The patch quotes
the files it reverts, so its lines can contain relative Markdown links — for example the
pack README's link to `scaffold/AGENTS.md`. Those links are relative to the
*files being patched* (the pack root), not to the card.

`checks/gates/docs-links.mjs` reads the whole Markdown and runs its link and inline-token
resolvers over every line, fences included. A card then fails `pnpm verify` with
`missing scaffold/AGENTS.md`, resolved from `_backlog/bugs/`, even though the patch
applies cleanly and the links resolve where they belong.

The same defect appeared first as a `#development` fragment anchor in the install-guidance
card; that time the README link was rewritten to prose, which worked around the symptom.
The next card that patches a document would hit it again.

Card: [`BUG-117`](../../../_backlog/bugs/BUG-117-docs-links-diff-fence-prose.md).

## 可观察断言

- 入口: `pnpm verify` (`docs-links`) on a tree with a card whose evidence patch quotes a
  relative link.
- 看到: the link inside the ```diff fence is not resolved (it is patch data); a broken
  link in the same card's prose is still red; a dead path inside a ```sh example is still
  red.
- 反例: remove the diff-fence exclusion; the named regression goes red with the
  patch-relative link.

## What Changes

- `checks/gates/docs-links.mjs`: before the link and inline-token scans for one file, drop
  ```diff fence blocks (a patch is data); other fences and prose are scanned as before.
- One regression in `tests/checks/gates/repo-gates.test.mjs` with three facts: a patch
  link passes, a prose link fails, a ```sh example path still fails.
- 明确不做：changing the archive exemption, the token grammar, or which files are
  carriers.

## Capabilities

### New Capabilities

- none: the link gate's scan scope; the product is unchanged.

### Modified Capabilities

- none: the gate's contract already distinguishes history from live carriers; this adds
  the other half, data versus prose (`skip_specs`: gate and tests).

## Impact

- Owner files: `checks/gates/docs-links.mjs`, `tests/checks/gates/repo-gates.test.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every prose link and every non-diff fence keeps its verdict; archived
  cards and changes stay exempt; only ```diff blocks stop being scanned as prose.
- Acceptance: the regression red before the change and green after; `pnpm test:checks`,
  `pnpm verify:fast`, and `prove-red` for the card.

## Decomposition

- source_issue: `BUG-117-docs-links-diff-fence-prose`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one scan-scope rule in one owner.
- not_split_because: the exclusion and its three boundaries are one predicate.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the per-file scan in `checks/gates/docs-links.mjs`
- seam: gate
- bounded question: Which Markdown text is a live prose claim, and which is stored data?
- adjacent contracts: the archive exemption, the inline-token grammar, the packed-doc
  checker (which will use the same rule).
- evidence seam: `tests/checks/gates/repo-gates.test.mjs` with a card fixture.
- not in scope: the token grammar, the carrier set, or the archive exemption.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the per-file scan in `checks/gates/docs-links.mjs`
- discovery entry: `pnpm verify` (`docs-links`) and `pnpm test:checks`
- earliest capture layer: the link scan's text
