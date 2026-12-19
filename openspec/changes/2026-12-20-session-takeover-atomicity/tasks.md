# Tasks

## 1. Takeover rollback red→green

- [x] 1.1 Add the named takeover-failure regression in `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` before the fix.
- [x] 1.2 Snapshot state before `releaseOwnerForTakeover` and restore state/CURRENT on a failing `workingDirectory.set` before returning the error.

## 2. Sighting

- [x] 2.1 Real entry: `enterSession({mode:'bind', takeover:true})` with a throwing `workingDirectory.set` leaves the old owner in place after the fix.
- [x] 2.2 Falsifier: removing the snapshot restore makes the named regression observe `session_id:null` and revision 1.

## Delivery Record

- 外部行为: a failed takeover returns an error and preserves the original session owner and revision in state.json.
- 影响面: `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/new-case.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/default-workspace.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/init.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: partial state mutation on failed takeover / revision drift
- 选层理由: direct `enterSession` with a throwing working-directory service is the smallest real seam; no model loop needed.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 passed; adjacent cockpit/view-model/situation/workspace/breaker 14 files 162 tests passed; `pnpm typecheck` PASS; `pnpm lint` PASS after the final edits; final `pnpm verify` 32 gates PASS (1 archive warning), after reviewer-requested fixes.
- 证据坐标: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- 先红检查: before fix the throwing service.set left `session_id:null` and `revision:1` (state changed) while returning an error.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- none: single-card atomic takeover contract; other cockpit route/projection changes are separate.
