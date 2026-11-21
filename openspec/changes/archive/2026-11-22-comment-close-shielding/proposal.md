# Proposal: comment-close-shielding

## Why

An HTML comment that contains an inline code span with `-->` closes early, so a
commented-out heading or table becomes visible and can satisfy a gate. A valid
Basis table wrapped in `<!-- ... `-->` ... -->` makes `runGate(run, 'basis')`
return `ok: true`, violating "A commented heading or table" and the new
inline-code rule's close side
([BUG-191](../../../_backlog/bugs/BUG-191-inline-code-comment-close.md)).

## 可观察断言

- 入口: `runGate(run, 'basis')` on a valid Basis whose `## Basis Items` table is inside an HTML comment containing `` `-->` ``.
- 看到: the gate fails as if the heading/table were absent; a normal comment still closes.
- 反例: remove the inline-code skip in the open-comment branch; the new corpus case accepts the commented table.

## What Changes

- One `commentClose` helper finds the first `-->` outside an inline code span.
- `stripComments` and `scanStructure` use it in their open-comment branches.
- The inline-code table/pipe behavior from BUG-184 is unchanged.
- 明确不做：changing table-cell splitting, fence precedence, the G21 rule, or the renderer.

## Capabilities

### New Capabilities

- none: `run-gates` owns the artifact grammar.

### Modified Capabilities

- `run-gates`: the comment-opening requirement drops the "closing precedence unchanged" clause; a new requirement covers the inline-code comment close.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `checks/test/suite-census.json`.
- Compatibility: a normal `-->` still closes; an unclosed span stays literal; the BUG-184 table pipe still reads as one cell.
- Acceptance: red corpus case before the fix, green after; `prove-red` RED then GREEN; the real basis gate rejects the commented table.

## Decomposition

- source_issue: `BUG-191-inline-code-comment-close`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one comment-close rule; one parser owner.
- not_split_because: the helper and its two open-comment consumers are one boundary.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `stripComments` / `scanStructure` in `packages/bizsim-pack/src/lib/document.mjs`
- seam: gate
- bounded question: which scanner decides that `-->` is inside inline code?
- adjacent contracts: the BUG-184 table/pipe rule; G21 comment closure; fence precedence.
- evidence seam: the real basis gate over a commented table; a normal comment boundary.
- not in scope: table-cell splitting, the brief renderer, or a new Markdown parser.
- triggered policies: none: the grammar contract is stated in `run-gates`; no cross-cutting policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `commentClose` in `document.mjs`
- discovery entry: `bsim check` / `buildProjection`
- earliest capture layer: the open-comment close scan
