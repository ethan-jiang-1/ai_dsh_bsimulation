# Proposal: cockpit-resilient-projection-and-situation-engine

## Why

UX v9 diagnostics (`_backlog/research/2026-12-15-decision-desk-middle-states-ux/`) established that the cockpit currently renders blind during middle states and transport disruptions: `/bizsim/projection` omits `run.status`, `run.revision`, `observed_at`, `pack_compat`, `blockers[]`, `candidates`, `research`, `publish`, `lineage`, `decisions`, `feedback_notes`, and active retry-breaker state; `StudioSourceItem` drops `readiness`; `store.ts` loses context or allows actions during stale fetches without tracking `sync_stale`/`lastSuccessAt`; `watchWorkspaceFiles` misses `decisions/`, `human/`, `research/`, `logs/`, `candidates/`, and `state.json`; and status badges across slots lack a single 3-axis situation engine synchronized with DSH `connection` and `userQuestions`.

## 可观察断言

- 入口: Host `/bizsim/projection` + `/bizsim/projection?detail=studio` and cockpit slots (`SessionHeaderChip`, `CaseProgressDock`, `CaseCard`, `Brief`, `DecisionView`).
- 看到: Read-only projection carries v9 lifecycle/blocker/pack-compat/decision/research/candidate/publish/breaker metadata and `sources[].readiness`; client retains prior projection with `syncStale: true` + frozen actions on transient fetch failure, clears cache on explicit `no-run`, and derives uniform stage/owner/fault states across every slot.
- 反例: Dropping v9 fields from `buildProjection()`, allowing actions while `syncStale === true`, or desynchronizing `deriveCaseSituation()` fails `tests/lib/cockpit/projection-v9.spec.ts` or `tests/contracts/situation-engine.spec.ts`.

## What Changes

- Extract pure read-only enrichment collector `src/cockpit/projection-enrichment.ts` and extend `buildProjection()` + `projectionRoute` (optional `breaker` snapshot) + `StudioSourceItem.readiness`.
- Track `syncStale`, `lastSuccessAt`, and expanded `projectionFingerprint` in `src/client/contract/store.ts` with `no-run` cache eviction and action freezing while stale.
- Expand `desiredWatchTargets` in `src/client/contract/enhancements.tsx` and observe optional `connection` & `userQuestions` via `ctx.get(...)` (`R-041`).
- Introduce pure 3-axis `deriveCaseSituation()` in `src/client/contract/situation.ts` and wire it through `view-model.ts`, `ambient.tsx`, `case-card.tsx`, and `dictionaries-{zh,en}.ts`.
- 明确不做：No client writes or browser `runs/` scans (`R-037`), no Decision Desk layout overhaul yet (Change B2), and no adaptive Brief / GoalBar / tool-view polish yet (Change B3).

## Capabilities

### New Capabilities

- none: extends existing `cockpit/projection` and `cockpit/ui` contracts

### Modified Capabilities

- `cockpit/projection`: expose read-only v9 lifecycle/compatibility/blocker/candidate/research/publish/lineage/decision/feedback/breaker projection fields and `sources[].readiness`
- `cockpit/ui`: add resilient `syncStale` store freshness, expanded workspace file watches, and the pure 3-axis `deriveCaseSituation()` engine wired across slots

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/client/contract/{types,store,situation,view-model,format,enhancements,dictionaries-zh,dictionaries-en}.ts(x)`, `packages/bizsim-pack/src/client/{ambient/ambient,cases/case-card}.tsx`
- Compatibility: purely additive optional projection fields; legacy and `v7..v12` read-only compatibility preserved.
- Acceptance: `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`, `pnpm test`, `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-15-ux-v9-decision-desk-and-resilient-cockpit`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: Change 1 establishes the v9 data projection, transport freshness, and 3-axis situation engine; Change 2 unifies the six-section Decision Desk; Change 3 adds adaptive Brief, GoalBar/deliverable polish, commercial term split, and typed tool views.
- not_split_because: The expanded projection schema, `store.ts` freshness/fingerprint/watch substrate, and `deriveCaseSituation()` engine form one indivisible contract consumed by Change 2 and Change 3.
- landing_order: First of 3 changes (prerequisite for B2 Decision Desk and B3 adaptive Brief).

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` and `packages/bizsim-pack/src/client/contract/situation.ts`
- seam: ui
- bounded question: How can the cockpit project full middle-state truth read-only, degrade safely on transient sync failures without losing context or allowing stale writes, and unify stage/owner/fault derivation across all slots?
- adjacent contracts: `src/lib/gates/agent-pack.ts` (`compareAgentPack`), `src/lib/decisions.ts` (`comparisonSet`, `retryExhausted`), `src/host/retry-breaker.ts`, DSH `connection` & `userQuestions`
- evidence seam: `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`
- not in scope: six-section Decision Desk unified layout (Change B2), adaptive Brief / GoalBar / typed tool views (Change B3)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: packages/bizsim-pack/src/cockpit/ & src/client/contract/
- discovery entry: packages/bizsim-pack/src/client/contract/situation.ts
- earliest capture layer: in-process vitest (`tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`)
