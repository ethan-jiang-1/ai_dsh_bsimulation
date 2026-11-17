# Proposal: proof-title-extraction

## Why

Two repository checks read a suite's source with a regex that has no lexical state:

- `checks/gates/openspec.mjs`'s `sourceWithoutComments` gates `testTitles`, which the
  `openspec` gate uses to reconcile a `docs/spec-trace.md` proof with a real test;
- `checks/test/lanes.mjs`'s `stripComments` gates `testCount`, which the suite census
  uses to pin each suite's case count.

Both strip `/\*[\s\S]*?\*/` from the raw text. A fixture that contains a glob string —
`checks/probe/<glob>.mjs`, the exact shape of the `surface`/`docs-links` fixtures — opens a
"comment" that swallows every following test. Measured: adding one such fixture to
`tests/checks/gates/repo-gates.test.mjs` dropped `testTitles` from 34 titles to 24 and
made `pnpm openspec:check` report a real test as missing; the census counted 38 cases
for a file that `node --test` runs with 40.

The contract is CHARTER §4 ("a proof names the assertion"): a proof-existence check that
cannot see a title is not checking the proof. The census's contract is the same
observation rule: a count derived from text must be the count of the code, not of a
truncated string. Both owners already say so in their own comments; the implementation
did not.

Card: [`BUG-104`](../../../_backlog/bugs/BUG-104-proof-title-comment-stripping.md).

## 可观察断言

- 入口: `pnpm openspec:check` (spec-trace reconciliation) and `pnpm test:census`
  (the suite census a person runs after adding a case).
- 看到: a suite whose fixture contains a glob string still yields every following test
  title and case; a real block comment still hides its quoted `test(...)`; the census
  matches `node --test`'s case count.
- 反例: restore the regex stripper; `a glob inside a fixture does not hide the following
  test titles` and the census case go red.

## What Changes

- `checks/gates/lib.mjs` exports `stripSourceComments(text)`: one pass over the source,
  carrying string/template state (with escapes) so `//` and `/*` are comments only
  outside a literal; a block comment becomes a space (no token joining).
- `checks/gates/openspec.mjs` and `checks/test/lanes.mjs` both use it; their local
  regexes are deleted.
- Tests: a title-extraction regression, a census-count regression, and the boundary
  that a real comment still hides its quoted test.
- 明确不做：handle regex literals (an unescaped `//` or `/*` is not valid inside one),
  add a JS parser dependency, or change which titles/cases are counted.

## Capabilities

### New Capabilities

- none: repository tooling; no product capability changes.

### Modified Capabilities

- none: the observation rule already exists in CHARTER §4 and the census contract; this
  change makes the implementation observe the code (`skip_specs`: gates, tests).

## Impact

- Owner files: `checks/gates/lib.mjs`, `checks/gates/openspec.mjs`,
  `checks/test/lanes.mjs`, `tests/checks/gates/openspec-flow.test.mjs`,
  `tests/checks/test/suite-discovery.test.mjs`, `checks/test/suite-census.json`.
- Compatibility: every title/case count on the current tree is unchanged except the
  suites that were being truncated (`repo-gates` 38 → its real 40); the census is
  re-recorded, and `docs/spec-trace.md` keeps its current rows green.
- Acceptance: the two named regressions red before the fix and green after;
  `pnpm test:checks`, `pnpm openspec:check`, `pnpm test:census`, `pnpm verify:fast`,
  and `prove-red` for the card.

## Decomposition

- source_issue: `BUG-104-proof-title-comment-stripping`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one primitive (comment stripping over JS source) in two owners, one landing.
- not_split_because: the title extractor and the census counter must share one implementation, or the next glob fixture re-drifts them.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `stripSourceComments` in `checks/gates/lib.mjs`
- seam: gate
- bounded question: What counts as a comment when the tool reads a test suite as text?
- adjacent contracts: the suite census's case count, `docs/spec-trace.md`'s proof rows, the lane grammar's `test(` counting.
- evidence seam: `tests/checks/gates/openspec-flow.test.mjs` (titles) and `tests/checks/test/suite-discovery.test.mjs` (counts).
- not in scope: a JS parser, regex-literal state, or changing titles/case counts.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `stripSourceComments` in `checks/gates/lib.mjs`
- discovery entry: `pnpm openspec:check` and `pnpm test:census`
- earliest capture layer: the shared source-text helper
