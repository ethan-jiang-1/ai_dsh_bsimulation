# Proposal: fix-research-markdown-table-escaping

## Why

`writePlan`, `writeResults`, and `sourceRow` in `packages/bizsim-pack/src/lib/research.mjs` interpolate raw strings (`purpose`, `license`, `note`, `owner`, etc.) directly into Markdown table rows without escaping `|` or flattening `\r`/`\n`, causing `parseDocument` to emit `G11`/`G12` grammar errors on generated `research/RESEARCH_PLAN.md`, `research/RESULTS.md`, and `basis/BASIS.md` (`BUG-462`).

## 可观察断言

- 入口: `bsim research plan|record` / `writePlan` & `writeResults`
- 看到: `RESEARCH_PLAN.md`, `RESULTS.md`, and appended `BASIS.md ## Sources` rows escape `|` as `\|` and normalize CR/LF to spaces so `parseDocument` produces zero `G11`/`G12` table issues while leaving plain URLs/notes unchanged.
- 反例: removing `escapeMdCell` from `tableRow` makes `tests/lib/method/research.e2e.mjs` fail red with `G11`/`G12`.

## What Changes

- Add shared `escapeMdCell(value)` and `tableRow(cells)` helpers in `packages/bizsim-pack/src/lib/research.mjs` and route `writePlan`, `writeResults`, and `sourceRow` through `tableRow`.
- Add permanent regression test in `tests/lib/method/research.e2e.mjs` round-tripping generated Markdown through `parseDocument`.
- 明确不做：不改变 `research/plan.json`、`research/results.json` 或 `basis/sources.json` 的原始内容与表头结构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/research.mjs`
- Compatibility: backward-compatible; existing clean strings are untouched.
- Acceptance: `tests/lib/method/research.e2e.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-462-research-markdown-tables-unescaped-pipe-newline`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single module `packages/bizsim-pack/src/lib/research.mjs` owns Markdown table serialization for research artifacts.
- not_split_because: One shared cell-escaping rule across all research Markdown table writers.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/research.mjs`
- seam: protocol
- bounded question: Do research Markdown table writers preserve column integrity under `|` and newline inputs when parsed by `parseDocument`?
- adjacent contracts: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`
- evidence seam: `tests/lib/method/research.e2e.mjs`
- not in scope: JSON schemas or research CLI flag parsing
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/research.mjs`
- discovery entry: `bsim research`
- earliest capture layer: `tests/lib/method/research.e2e.mjs`
