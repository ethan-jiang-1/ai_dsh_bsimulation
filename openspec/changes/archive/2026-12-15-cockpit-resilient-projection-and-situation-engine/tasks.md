# Tasks

## 1. Red tests first (TDD)

- [x] 1.1 Create `tests/lib/cockpit/projection-v9.spec.ts` proving read-only `buildProjection(runDir)` emits v9 fields (`run.status`, `run.revision`, `observed_at`, `simulation.method`, `pack_compat`, `blockers`, `candidates`, `research`, `publish`, `lineage`, `decisions`, `feedback_notes`) without disk writes, `projectionRoute` attaches active session `breaker`, and `StudioSourceItem` preserves `readiness`
- [x] 1.2 Create `tests/contracts/situation-engine.spec.ts` testing `deriveCaseSituation()` across all `(stage × owner × fault)` combinations, DSH `connection` & `userQuestions` overrides, `store.ts` `syncStale`/`lastSuccessAt`/`no-run` eviction/action freeze, and expanded `projectionFingerprint` + `watchWorkspaceFiles`

## 2. Implementation & Docs

- [x] 2.1 Extend `packages/bizsim-pack/src/shared/contracts.ts` and `packages/bizsim-pack/src/client/contract/types.ts` with v9 projection types, `StudioSourceItem.readiness`, `syncStale`, `lastSuccessAt`, and `CaseSituation`
- [x] 2.2 Add `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, wire it into `packages/bizsim-pack/src/cockpit/projection.ts`, export `readRetryBreakerSnapshot` in `packages/bizsim-pack/src/host/retry-breaker.ts`, and attach optional session `breaker` in `packages/bizsim-pack/src/cockpit/routes.ts` + `packages/bizsim-pack/src/index.ts`
- [x] 2.3 Add `packages/bizsim-pack/src/client/contract/situation.ts`, harden `store.ts` / `format.ts` / `enhancements.tsx` (`syncStale`, `no-run` cache clear, expanded `projectionFingerprint` & `desiredWatchTargets`, optional `ctx.get('connection')`/`userQuestions`), wire `view-model.ts`, `ambient/ambient.tsx`, `cases/case-card.tsx`, and add bilingual `dictionaries-{zh,en}.ts` keys
- [x] 2.4 Register new modules/tests in `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `tests/lib/README.md`, `tests/contracts/README.md`, update `docs/reference/spec-trace.md`, and run `pnpm verify --strict-warnings`

## 3. Sighting

- [x] 3.1 Real entry: `buildProjection` / `/bizsim/projection` and mounted `SessionHeaderChip` / `CaseProgressDock` / `CaseCard` reading live/stale/disconnected/blocked projections
- [x] 3.2 Falsifier: omit `pack_compat` or bypass `syncStale` freeze -> new tests go red; restore and verify green

## Delivery Record

- 外部行为: Read-only `/bizsim/projection` exposes v9 middle-state metadata (`run.status`, `run.revision`, `observed_at`, `simulation.method`, `pack_compat` with `recoverable`/`commands`, deterministic `blockers[]`, `candidates`, `research`, `publish` distinguishing `closed_unpublished` vs `accepted_working_view`, `lineage`, `decisions`, `feedback_notes`, and session `breaker`); client preserves stale snapshots on transient failures with `syncStale`/`lastSuccessAt` while freezing actions, clears cache on `no-run`, watches `decisions`/`human`/`research`/`logs`/`pev`/`candidates`, and derives single-source 3-axis situations across topbar chip, dock, and case cards
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/situation.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/contract/enhancements.tsx`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/cases/case-card.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/lib/README.md`, `tests/contracts/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema, persistence, browser
- 选层理由: `tests/lib/cockpit/projection-v9.spec.ts` exercises real host `buildProjection` + route handler read-only behavior over on-disk case fixtures, and `tests/contracts/situation-engine.spec.ts` tests pure `deriveCaseSituation()` + `store.ts` state transitions deterministically in milliseconds
- 台阶: 2 (行为 spec)
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm test` (315/315 files, 2955/2955 tests), `pnpm test:client:whole` (6/6 files, 43/43 tests), `pnpm test:bilingual`, `pnpm verify --strict-warnings`
- 证据坐标: `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `tests/contracts/cockpit-client.spec.ts`
- 先红检查: confirmed `projection-v9.spec.ts` & `situation-engine.spec.ts` failed missing-symbol/assertion prior to implementing enrichment and `deriveCaseSituation`
- 未执行的检查: full browser screenshot run (`pnpm test:page` runs in B2/B3 UI slices)

## Deviation Register

- none: fixed stale `_backlog` cross-references pointing at archived Issue 1 (`2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md`) so `docs-links` gate stays green with `--strict-warnings`
