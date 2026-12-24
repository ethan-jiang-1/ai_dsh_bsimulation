# Tasks

## 1. Defect-class ledger truth fixes

- [x] 1.1 Red tests landed in `tests/checks/analyze/round8-defect-class-truth.test.ts` (registered in `tests/checks/README.md`)
- [x] 1.2 Fixes landed in `tools/backlog/defect-class.ts` and `probes/analyze/defect-families.json`
- [x] 1.3 Existing defect-class assertions updated for the all-dates live round semantics

## 2. Sighting

- [x] 2.1 Real entry: `pnpm probe:defect-class --card BUG-1138…` reports the restored round; `pnpm verify:fast` stays green
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1138 … BUG-1144` shows per-card RED→GREEN

## Delivery Record

- 外部行为: the defect-class ledger counts every escaped date from escape-stats, rejects symlink/glob asset escapes, reports malformed rows as data, cannot have its round lowered by `opened` backdating, treats prototype keys as unregistered, and enforces `solo|cluster`.
- 影响面: `tools/backlog/defect-class.ts`, `probes/analyze/defect-families.json`, `tests/checks/analyze/round8-defect-class-truth.test.ts`, `tests/checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: ledger data drift / path containment / recurrence gate bypass / malformed-JSON crash
- 选层理由: the in-process defect-class suite exercises the reader, round math, asset containment and gate predicate directly; a CLI probe adds only process cost for the same predicates.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/analyze/round8-defect-class-truth.test.ts tests/checks/analyze/defect-class.test.ts` (2 files, 23 passed), `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (7/7)
- 证据坐标: `tests/checks/analyze/round8-defect-class-truth.test.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:spec`, `test:e2e`, `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants` (no shipped pack source moved; the targeted suite plus typecheck/verify are this change's evidence)
- 删除项: the live-date `<= opened` filter in `roundOrdinal` is deleted (all class dates now count); the lexical-only containment branch and the unchecked `编组` truthiness branch are deleted.
- 归属文件: `tools/backlog/defect-class.ts`, `probes/analyze/defect-families.json`, `tests/checks/analyze/round8-defect-class-truth.test.ts`, `tests/checks/README.md`

## Deviation Register

- none: all seven cards land inside their planned owner files without expanding scope.
