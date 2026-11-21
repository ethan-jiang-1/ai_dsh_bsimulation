# Proposal: inline-code-shielding

## Why

A valid table whose cell contains an inline code span with a pipe — for example
`` `basis|sources` `` — is split into two cells by `splitRow`, so the row width
exceeds the header and the grammar reports G11. A delivered run
(`runs/l4-lead-20261028`) then reads as degraded in the cockpit. The same
"inline code hides metacharacters" rule already exists in `stripComments` but
has no owner shared with table-cell splitting
([BUG-184](../../../_backlog/bugs/BUG-184-grammar-inline-code-table-pipe.md)).

## 可观察断言

- 入口: `bsim check` or `buildProjection()` on a run whose valid table cell holds `` `basis|sources` ``.
- 看到: no G11; the row keeps the header's width and the span is one cell.
- 反例: remove the inline-code skip in `splitRow`; the new corpus case and the named regression go red with G11.

## What Changes

- One `inlineCodeEnd` helper owns the inline-code span boundary.
- `splitRow` copies a span verbatim, so a pipe inside it is cell content.
- `stripComments` reuses the same helper instead of carrying a second scanner.
- 明确不做：changing the G11 rule, fence/comment precedence, the table schema, or the renderer.

## Capabilities

### New Capabilities

- none: `run-gates` owns the artifact grammar.

### Modified Capabilities

- `run-gates`: inline code hides a table-cell pipe and comment markers; an escaped pipe outside a span stays literal.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/assessment/valid/register.md`, `checks/test/suite-census.json`.
- Compatibility: valid tables with inline-code pipes now pass; truly multi-column tables still fail G11; escaped pipes, fences, and comments keep their behavior.
- Acceptance: red corpus case before the fix, green after; `prove-red` RED then GREEN; the named run's projection has no G11.

## Decomposition

- source_issue: `BUG-184-grammar-inline-code-table-pipe`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one grammar fact; one parser owner.
- not_split_because: the cell split and the comment scan are the same inline-code boundary.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `splitRow` in `packages/bizsim-pack/src/lib/document.mjs`
- seam: gate
- bounded question: which scanner decides that a `|` is inside inline code?
- adjacent contracts: G11 width, G21 comments, fence precedence.
- evidence seam: the real assessment gate over the corpus document; `buildProjection` on the delivered run as local observation.
- not in scope: a new grammar rule, a Markdown library, or a renderer change.
- triggered policies: none: the grammar contract is stated in `run-gates`; no cross-cutting policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `splitRow` / `inlineCodeEnd` in `document.mjs`
- discovery entry: `bsim check` and the cockpit projection
- earliest capture layer: the table-row split
