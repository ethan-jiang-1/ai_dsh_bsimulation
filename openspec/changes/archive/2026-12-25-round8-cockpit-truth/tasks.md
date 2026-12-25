# Tasks

## 1. Cockpit projection truth fixes

- [x] 1.1 Red tests landed in `tests/lib/cockpit/round8-cockpit-truth.spec.ts` (registered in `tests/lib/README.md`)
- [x] 1.2 Fixes landed in `cockpit/{projection,projection-enrichment,cases,process}.ts`, `client/contract/{what-if-calc,diagnostics}.ts`
- [x] 1.3 Existing cockpit suites stay green (updated the verdict-cap count expectation for read-all semantics)

## 2. Sighting

- [x] 2.1 Real entry: `buildProjection` / `readCases` / `buildProcessDetail` report the legacy, malformed, portable and verdict-seat truth; `extractWhatIfDrivers` keeps the base in bounds
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1145 … BUG-1152, BUG-1199` shows per-card RED→GREEN

## Delivery Record

- 外部行为: the read-only cockpit projection resolves legacy schema and method via the domain owners, surfaces malformed and unreadable artifacts as errors/readErrors, leaks no host path, aligns process verdict counts with the panel, keeps tiny driver bases in range, and guarantees string diagnostics.
- 影响面: `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/client/contract/diagnostics.ts`, `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: projection derived-state drift / readError classification / host-path leak / numeric bound / client diagnostics type
- 选层理由: the in-process cockpit spec exercises the projection reader and client contract functions directly; a browser probe adds no new predicate for this layer.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/cockpit/round8-cockpit-truth.spec.ts` (9 passed), `pnpm exec vitest run … tests/lib/cockpit/*.spec.ts tests/contracts/cockpit-charts-whatif.spec.ts` (17 files, 165 passed), `pnpm build:pack`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (9/9)
- 证据坐标: `tests/lib/cockpit/round8-cockpit-truth.spec.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants`
- 删除项: the projection's private legacy-version and legacy-method fallbacks and the capped-seats arithmetic are deleted in favor of the canonical owners / all-verdict read; the `JSON.stringify`-only diagnostics return is deleted.
- 归属文件: `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/client/contract/diagnostics.ts`, `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/README.md`

## Deviation Register

- none: all nine cards land inside their planned owner files without expanding scope.
