# Tasks

## 1. Round 7 cockpit and client truth fixes

- [x] 1.1 Regression tests landed in `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` (registered in `tests/lib/README.md`)
- [x] 1.2 Surgical production fixes landed across `packages/bizsim-pack/src/cockpit/` and `src/client/`

## 2. Sighting

- [x] 2.1 Real entry: run `pnpm build:pack`, `pnpm typecheck`, `pnpm test:bilingual`, `pnpm test:client:whole`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`
- [x] 2.2 Falsifier: embed fix-only reverse patches, run `pnpm backlog:prove-red --batch`, and complete independent subagent review

## Delivery Record

- 外部行为: Fix 11 P1 cockpit/client truth defects (`BUG-1103..1113`).
- 影响面: `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/settings.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `tests/lib/cockpit/round7-cockpit-and-client.spec.ts`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: error leak / stale state / NaN / silent corruption
- 选层理由: In-process route/studio/cases/projection and React SSR specs exercise every defect deterministically without browser overhead.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm test:bilingual`, `pnpm test:client:whole`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast` (final run on HEAD recorded at archive)
- 证据坐标: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts`
- 先红检查: `pnpm backlog:prove-red --batch` executed across `BUG-1103..1113`
- 未执行的检查: `pack-artifact`, `pack-install`, `test:entry`, `test:coverage`, `test:mutants` (fast local gate; CI/release owns full pack/coverage/mutants)
- 归属文件: `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/settings.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `tests/lib/cockpit/round7-cockpit-and-client.spec.ts`, `tests/lib/README.md`

## Deviation Register

- none: all 11 cards land inside their planned owner files.
