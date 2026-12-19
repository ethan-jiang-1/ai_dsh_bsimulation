# Tasks

## 1. Projection truth red→green

- [x] 1.1 Add named regressions in `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` for BUG-832..835 before the fixes.
- [x] 1.2 Fix projection read-error/blocker classification, feedback directory and history lineage reads, readiness legacy classification, FINAL verified / superseded publish truth, syncStale propagation through the client VM, and the session-preserving breaker query.
- [x] 1.3 Keep existing projection/view-model/situation suites green.

## 2. Sighting

- [x] 2.1 Real entry: `buildProjection` / `deriveCaseViewModel` / `FullLifecycleDossier` SSR / `/bizsim/projection?session=…` with the Round 1 malformed artifacts and stale view.
- [x] 2.2 Falsifier: restoring the pre-fix blocker/readibility/lineage/membership conditions or dropping `session` in `applyResolvedRunToUrl` or dropping `syncStale` in the dossier makes the matching named regression red.

## Delivery Record

- 外部行为: projection and derived views no longer launder gate errors into unreadable blockers, stale into actionable, legacy into not-ready, invalid FINAL into verified, superseded into published, or hide a session's active retry breaker.
- 影响面: `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/new-case.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/default-workspace.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/init.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: projection/UI state truth drift / stale eligibility / publish readiness
- 选层理由: `buildProjection` and `deriveCaseViewModel` plus one real SSR of the dossier reproduce each lie at the lowest in-process seam; `/bizsim/projection` harness covers the session query.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 passed; adjacent cockpit/view-model/situation/workspace/breaker 14 files 162 tests passed; `pnpm typecheck` PASS; `pnpm lint` PASS after the final edits; final `pnpm verify` 32 gates PASS (1 archive warning), after reviewer-requested fixes.
- 证据坐标: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/cockpit-view-model.spec.ts`, `tests/contracts/situation-engine.spec.ts`
- 先红检查: before fixes, stale dossier derived inner `none/canAct=true`, G12 produced empty readErrors plus an unreadable blocker and corrupt status, feedback dir errors were 0/0, rerunCount was 0, legacy readiness was not legacy, FINAL directory verified true, superseded stage was published, and `?session` projection had no breaker field.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- none: all four cards come from the same projection-truth derivation family; route validation and takeover transaction are separate.
