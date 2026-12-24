# Tasks

## 1. Closeout receipt and prove-red tooling truth fixes

- [x] 1.1 Red tests landed in `tests/checks/dev/round8-closeout-proof-truth.test.ts` (registered in `tests/checks/README.md`)
- [x] 1.2 Fixes landed in `tools/dev/closeout-receipt.ts`, `tools/backlog/prove-red.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `tools/dev/README.md`
- [x] 1.3 Existing closeout/backlog/openspec suites stay green (4 files, 44 passed)

## 2. Sighting

- [x] 2.1 Real entry: digest changes when .gitignore/mode/vendor types change; patchPaths no longer yields `note`; writer accepts alt bullets and scoped sections and writes a valid note; no-git fallback plan lists `test`
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1169 … BUG-1172, BUG-1193 … BUG-1195` shows per-card RED→GREEN

## Delivery Record

- 外部行为: closeout receipts now digest every suite-read input (unclassified tracked files, file mode, gitignored vendor type declarations); prove-red reads patch file headers only; writer rewrites only the evidence mutation line, accepts alt bullets, and produces a valid note; no-diff fallback runs `test`.
- 影响面: `tools/dev/closeout-receipt.ts`, `tools/backlog/prove-red.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `tools/dev/README.md`, `tests/checks/dev/round8-closeout-proof-truth.test.ts`, `tests/checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: runner-gate-selection-gap / unanchored-string-match
- 选层理由: the in-process tooling suites call the exact receipt/prove-red functions; the CLI adds no predicate.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/dev/round8-closeout-proof-truth.test.ts` (7 passed), `pnpm exec vitest run … tests/checks/dev/closeout-receipt.test.ts tests/checks/backlog/prove-red.test.ts tests/checks/openspec/closeout.test.ts tests/checks/openspec/archive-change.test.ts` (4 files, 44 passed), `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (7/7)
- 证据坐标: `tests/checks/dev/round8-closeout-proof-truth.test.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:spec`, `test:e2e`, `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants`
- 删除项: the content-only file hash and fixed-root file lists, the every-line patchPaths matcher, the whole-card single-hyphen mutation regex, and the no-diff test:coverage fallback are deleted.
- 归属文件: `tools/dev/closeout-receipt.ts`, `tools/backlog/prove-red.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `tools/dev/README.md`, `tests/checks/dev/round8-closeout-proof-truth.test.ts`, `tests/checks/README.md`

## Deviation Register

- none: all seven cards land inside their planned owner files without expanding scope.
