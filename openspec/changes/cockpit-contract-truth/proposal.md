# Proposal: cockpit-contract-truth

## Why

The cockpit read model keeps two parallel shapes for the same runtime facts. The host `RunProjection`/`ProcessDetail`/`StudioDetail` and the client copies in `src/client/contract/types.ts` have drifted (`ProcessGateEntry.last`, a ghost `ProcessDetail.conditions`, a missing `StudioBasisItem.route`, nullable `confidence`), `breaker` only exists after a spread in `cockpit/routes.ts`, and every client `response.json() as T` trusts the wire without a runtime check. `?detail=bogus` silently serves the brief projection, `_run-settings.json` has three drifting type declarations and an unlocked read-modify-write, and `assessment/DECISION.json` is validated twice through loose `Record<string, unknown>` filters.

This is change 1/4 of issue `2026-12-27-shape-runtime-contracts` (`cockpit-contract-truth`), the class-contract change the design (`2026-12-27-shape-runtime-contracts-design.md` §1) scoped to the cockpit read contract and the brief parser.

## 可观察断言

- 入口: `GET /bizsim/projection?detail=…`, `POST /bizsim/run-settings`, and `bsim brief` (points a person reaches in the cockpit HTTP surface and the brief CLI).
- 看到: one shared DTO set backs the host projection, process, studio and cases payloads and the client readers; a malformed HTTP JSON payload and an unknown `detail` fail closed; two concurrent settings writers keep both updates; legacy `v7..v14` briefs read the same and are never rewritten.
- 反例: break `buildProjection()`'s `breaker` producer or a shared leaf field and the compile-time assignability assertion / wire snapshot fails; return a `null`/array body from a covered endpoint and its client surface lands in the existing error state instead of rendering; run two unlocked settings writers and the concurrency test loses one update; normalise legacy brief aliases on disk and the `v7..v12` sample replay digest fails.

## What Changes

- Move the Host↔Client projection/process/studio/cases/run-settings DTO declarations to `packages/bizsim-pack/src/shared/contracts.ts`; the host producers and `src/client/contract/types.ts` import the same declarations. `buildProjection()` supplies `breaker` itself and is compile-time assignable to the shared `ProjectionData`. The parity suite drops its four handwritten mappers and feeds real payloads.
- Add one zero-dependency client wire-narrowing helper and route every `response.json() as T` in `src/client/**` through it; malformed shapes fail through the existing error path.
- Answer `?detail=bogus` with HTTP `400` and stable `code: 'invalid-detail'`; delete the redundant `isRecord(payload) ? payload : {}` fallback after the cases request has been proven to be an object.
- One `RunSettings` type; `writeRunSettings()` does read→merge→normalize→tmp→rename under a workspace-level lock beside `_run-settings.json` (the existing synchronous lock primitive, not the run-level `withLock`).
- One `ValidatedBrief` parser behind `readBrief`/`validateBrief`; legacy `dissent`/`criterion`/`ask.recommended` aliases normalise in memory only and are never written back; redundant `Record<string, unknown>` filtering in `brief-*`/`executive-brief-export` is removed where the typed parser makes it redundant.
- 明确不做: no discriminated union for `NoRunProjection | ActiveRunProjection`; no Zod/Valibot or other runtime dependency (R-003); no removal of `< v7` compatibility branches; no changes to `state.json` schema versions or the `v7..v14` read path (R-028); no shell-seam, write-path-atomicity, dead-API or constructive-type work (changes 2–4); no `vendor/dsh` edits.

## Capabilities

### New Capabilities

- none: `cockpit/projection` and `artifacts/decision-brief` already own these contracts.

### Modified Capabilities

- `cockpit/projection`: an unknown `detail` value is a coded 400; client HTTP JSON is narrowed at the wire boundary; settings writes serialise under one workspace-level lock.
- `artifacts/decision-brief`: one validated-brief parser reads every brief with read-only legacy alias normalisation.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `src/cockpit/{projection,process,studio,cases,routes}.ts`, `src/client/contract/{types,store,settings,actions,format,settings-sync,studio-store,intake-actions}.ts(x)`, `src/client/decision/brief.tsx`, `src/lib/{run-settings,brief-core,brief-crosscheck,brief-readiness,brief-render}.ts`, `src/shared/executive-brief-export.ts`, together with their tests.
- Compatibility: legal request JSON stays byte-identical (characterisation snapshot first); legacy briefs keep reading; only an unknown `detail` gains a 400, and corrupt/unreadable `_run-settings.json` now fails closed (`500 settings-unreadable`) instead of silently replacing the file with defaults. `_run-settings.json` stays at the same path and JSON shape.
- Acceptance: AC1–AC3 of the source issue plus the negative (no wire change for legal requests); target suites are the new wire-contract tests, `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/lib/run/run-settings.spec.ts`, `tests/lib/gates/brief*.e2e.ts`, `tests/contracts/dsh-whole-client-*.vitest.ts`, and `pnpm verify:fast` + `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-27-shape-runtime-contracts`
- change_count: 4
- this_change: 1/4
- carried_issues: none
- why_this_many: the source issue names four independent contract faces; this change takes the cockpit read contract (`cockpit/projection` + `artifacts/decision-brief`) within the ≤2-capability / ≤4-requirement envelope; state types, write-path atomicity and the shell seam are separate capability boundaries.
- not_split_because: shared DTOs, HTTP narrowing, detail validation, the settings lock and the validated brief parser are the one “runtime facts have one source of truth” contract family for the cockpit read path; they share the same producer/consumer files and one wire snapshot.
- landing_order: cockpit-contract-truth → state-truthful-types → write-path-atomicity → shell-touch-seam

## Change Focus

- primary owner: cockpit/projection
- seam: state
- bounded question: do the host cockpit read model, its client consumer and the `DECISION.json` reader each have one runtime shape and fail closed on malformed input without changing legal wire JSON?
- adjacent contracts: `artifacts/decision-brief`, `run/protocol` (read-only compat), `cockpit/decision-ui` + `cockpit/workspace-ui` consumers.
- evidence seam: `tests/lib/cockpit/`, `tests/lib/run/run-settings.spec.ts`, `tests/lib/gates/brief*.e2e.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/dsh-whole-client-*.vitest.ts`.
- not in scope: changes 2–4 of the issue (constructive unions, dead API, write-path atomicity, shell seam), and anything under `vendor/dsh`.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/zero-approval-runtime.md`.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/contracts.ts`
- discovery entry: `GET /bizsim/projection` (cockpit read model), `POST /bizsim/run-settings`, `bsim brief`
- earliest capture layer: `tests/contracts/cockpit-surface-parity.spec.ts` + `tests/lib/cockpit/projection-wire-contract.spec.ts`
