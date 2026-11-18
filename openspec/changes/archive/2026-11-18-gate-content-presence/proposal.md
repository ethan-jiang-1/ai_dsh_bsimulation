# Proposal: gate-content-presence

## Why

Five product gates require a section and then accept a body that carries no data:

- `assessment`: `## Core conclusion` and `## Human decisions needed` are only checked
  with `hasSection`; emptying either (or leaving one fenced block) stays green.
- `basis`: `## Readiness Summary` is only checked for existence; deleting its data rows,
  leaving the header and delimiter, stays green.
- `sources`: `## Coverage` needs the table and its columns, but zero data rows pass.
- `final`: every required section is checked as `sectionBody(...) === null`; an empty
  body, or one holding only a fence, passes (`Evidence map`/`Open gaps` were fixed,
  the others were not).
- `panel`: each report is "the first non-empty body line"; a `### none today` heading or a
  header-only table counts as content.

A gate that says "the artifact has a conclusion" must read the conclusion, not the
heading. All five share one rule: **content is data — unfenced prose lines or table data
rows; headings, table scaffolds, and fenced blocks are not content.** Cards:
[`BUG-120`](../../../_backlog/bugs/BUG-120-assessment-empty-sections.md) (primary),
[`BUG-121`](../../../_backlog/bugs/BUG-121-basis-empty-readiness.md),
[`BUG-122`](../../../_backlog/bugs/BUG-122-sources-empty-coverage.md),
[`BUG-123`](../../../_backlog/bugs/BUG-123-final-empty-sections.md),
[`BUG-124`](../../../_backlog/bugs/BUG-124-panel-empty-reports.md).

## 可观察断言

- 入口: `bsim check --gate <assessment|basis|sources|final|panel>` and `pnpm test:spec`.
- 看到: a required section whose body is empty, fence-only, heading-only, or a table
  header/delimiter without data rows fails with a named error; a real prose line, list
  item, or table data row passes.
- 反例: restore any one gate's old check; its named regression goes red.

## What Changes

- `packages/bizsim-pack/src/lib/md.mjs`: one helper, `sectionContentLines` (and
  `hasSectionContent`), which returns a section's unfenced, non-structural lines — blank
  lines, headings, table delimiters, and table header rows are dropped.
- The five gates use it: `assessment` and `final` for required prose sections, `basis`
  for Readiness Summary, `sources` for Coverage, `panel` for its four reports.
- Five regressions in `tests/lib/gates/artifact-gates.spec.mjs` (four) and
  `tests/lib/gates/sources.spec.mjs` (one).
- 明确不做：changing the section names, the settlement/rows/columns rules, or the panel
  labels; `kill_criteria` may stay empty.

## Capabilities

### New Capabilities

- none: it sharpens an existing gate rule.

### Modified Capabilities

- `run-gates`: "A gate reads document structure, not fenced text" now also says a required
  section must carry content, not a heading, table scaffold, or fence.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/md.mjs`,
  `packages/bizsim-pack/src/lib/gates/{assessment,basis,sources,final,panel}.mjs`,
  `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/sources.spec.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: a section with real prose/list/table-row content is unchanged; a
  placeholder-shaped fixture becomes red, which is the point. The grammar parser and the
  fenced-text rule are reused, not duplicated.
- Acceptance: the five regressions red before the change and green after; `pnpm test:spec`,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-120-assessment-empty-sections`
- change_count: 1
- this_change: none
- carried_issues: `BUG-121-basis-empty-readiness`, `BUG-122-sources-empty-coverage`,
  `BUG-123-final-empty-sections`, `BUG-124-panel-empty-reports`
- why_this_many: one content predicate, five call sites that must agree.
- not_split_because: a per-gate change would copy the same predicate five times and let
  the definitions drift; the cards' own boundary is "same shape, different owner".
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `sectionContentLines` in `packages/bizsim-pack/src/lib/md.mjs`
- seam: gate
- bounded question: What counts as a required section's content?
- adjacent contracts: the artifact grammar (`G14`/fences), the settlement/rows/columns
  rules, the panel labels and `kill_criteria`.
- evidence seam: the five named gate tests over mutated valid artifacts.
- not in scope: the section names, the D-*/SRC-* reconciliation, or the verdict JSON shape.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `sectionContentLines` in `packages/bizsim-pack/src/lib/md.mjs`
- discovery entry: `bsim check --gate …` and `pnpm test:spec`
- earliest capture layer: the section body
