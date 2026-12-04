# Tasks

## 1. Escape Markdown table cells in research writers

- [x] 1.1 Add failing regression test in `tests/lib/method/research.e2e.mjs` asserting `parseDocument(...).documentTableIssues` is empty and column widths stay valid for `writePlan`, `writeResults`, and `appendSourceRow` with `|` and `\r`/`\n`
- [x] 1.2 Add `escapeMdCell` and `tableRow` in `packages/bizsim-pack/src/lib/research.mjs` and route `writePlan`, `writeResults`, and `sourceRow` through them
- [x] 1.3 Run `tests/lib/method/research.e2e.mjs`, `pnpm test:census`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `writePlan` / `writeResults` / `appendSourceRow` (`bsim research plan|record`) produce parseable `RESEARCH_PLAN.md`, `RESULTS.md`, and `BASIS.md` tables (`10/10` pass in `tests/lib/method/research.e2e.mjs`)
- [x] 2.2 Falsifier: reverting `escapeMdCell` / `tableRow` makes `tests/lib/method/research.e2e.mjs` fail red with `G11` and `G12` (`pnpm backlog:prove-red` RED -> GREEN)

## Delivery Record

- 外部行为: `writePlan`, `writeResults`, and `appendSourceRow` escape `|` as `\|` and normalize `\r`/`\n` to spaces in generated Markdown tables while preserving plain values.
- 影响面: `packages/bizsim-pack/src/lib/research.mjs`, `tests/lib/method/research.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / Markdown table grammar corruption (G11/G12)
- 选层理由: In-process `research.e2e.mjs` exercises the real `writePlan`/`writeResults`/`appendSourceRow` -> `parseDocument` boundary directly without LLM cost.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/method/research.e2e.mjs` (`10/10` pass); `pnpm test:census`; `pnpm verify:fast` (`PASS`, 21 gates)
- 证据坐标: `tests/lib/method/research.e2e.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="writePlan and writeResults escape pipes and newlines inside markdown tables" tests/lib/method/research.e2e.mjs` -> `AssertionError [ERR_ASSERTION]` (`G11`, `G12`)
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to batch settlement

## Deviation Register

- none: scoped to research Markdown table cell escaping (`BUG-462`)
