# Proposal: markdown-structure-integrity

## Why

The artifact grammar reads visible Markdown structure, but five holes let content that is
not visible (or not at the required level) satisfy a gate:

- an HTML comment region is text to `parseDocument`: a commented-out `## Basis Items`
  table, `## Coverage` table, Evidence map, or Core conclusion satisfies the gate
  (BUG-164), and a commented heading is a section that can steal the following table or
  trip G8 (BUG-182).
- a level-1 heading is skipped, so it does not end a `##` section: an empty
  `## Open gaps` followed by `# Appendix` prose reads as content (BUG-175).
- `findSection` ignores the heading level: `### Basis Items` satisfies a required `##`
  section (BUG-183).
- `splitRow` strips the outer trailing pipe before the escape-aware scan, so a cell
  ending in `\|` loses its pipe (BUG-176).

Cards: [`BUG-164`](../../../_backlog/bugs/BUG-164-html-comment-content-satisfies-gate.md)
(primary), [`BUG-175`](../../../_backlog/bugs/BUG-175-h1-does-not-end-section.md),
[`BUG-176`](../../../_backlog/bugs/BUG-176-escaped-pipe-cell-corrupted.md),
[`BUG-182`](../../../_backlog/bugs/BUG-182-comment-heading-steals-section.md),
[`BUG-183`](../../../_backlog/bugs/BUG-183-heading-level-ignored.md).

## 可观察断言

- 入口: every gate and the `document.mjs` queries; `pnpm test:spec` / `test:e2e`.
- 看到: a commented heading/table is absent; `###` does not satisfy `##`; an `#` appendix
  does not extend the previous `##`; a trailing `\|` keeps its pipe; an unclosed comment
  fails naming `G21`.
- 反例: restore any one parser behavior; its named regression goes red.

## What Changes

- `src/lib/document.mjs`: a G21 comment scan marks comment regions invisible (structure
  and content reads use the visible lines); the heading hierarchy includes level-1
  boundaries; `findSection` matches the requested level; `splitRow` keeps an escaped
  trailing pipe.
- `src/lib/md.mjs`: the content/line reads use the visible lines.
- `docs/design/85-artifact-grammar.md`: G21, the level rule, the H1 boundary, and the
  escaped trailing pipe.
- 明确不做：parsing HTML blocks other than comments; changing fence rules; changing a
  gate's required section names.

## Capabilities

### New Capabilities

- none: it repairs the one grammar every gate already reads through.

### Modified Capabilities

- `run-gates`: the grammar sees only visible structure (comments invisible, level exact,
  level-1 boundary) and keeps an escaped trailing pipe as content; an unclosed comment is
  `G21`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `src/lib/md.mjs`,
  `docs/design/85-artifact-grammar.md`, `tests/lib/method/document.spec.mjs`,
  `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: visible headings/tables/keys, fences, and existing section reads behave
  as before; a document with an unclosed comment now fails closed.
- Acceptance: the five regressions red before the change and green after; the spec/e2e
  lanes, `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-164-html-comment-content-satisfies-gate`
- change_count: 1
- this_change: none
- carried_issues: `BUG-175-h1-does-not-end-section`,
  `BUG-176-escaped-pipe-cell-corrupted`,
  `BUG-182-comment-heading-steals-section`, `BUG-183-heading-level-ignored`
- why_this_many: one grammar's visibility and level rules.
- not_split_because: all five are reads of the same parser; a gate cannot be fixed
  without the parser.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `document.mjs`'s visible-line model and heading lookup
- seam: protocol
- bounded question: Which structure does a gate see in a document?
- adjacent contracts: the gate readers (`md.mjs`), the grammar doc, the corpus fixtures.
- evidence seam: the parser unit tests and the real gates over a commented/leveled document.
- not in scope: HTML blocks, fence syntax, required section names.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `document.mjs`/`md.mjs`
- discovery entry: any gate read and `pnpm test:spec`
- earliest capture layer: the parser
