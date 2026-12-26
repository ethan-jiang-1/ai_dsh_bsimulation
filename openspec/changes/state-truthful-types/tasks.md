# Tasks

## 1. Constructive type owners

- [x] 1.1 Replace the `ArtifactSink` array expando with `{ readErrors: string[]; gateErrors: string[] }` in `cockpit/projection.ts`, route `noteArtifact`/`noteContent` by error class, rewire every helper and `projection-enrichment.ts`, and add `artifactSink(errors)` for the one-list callers (`process.ts`, `cases.ts`).
- [x] 1.2 Replace the `Number.MAX_SAFE_INTEGER` sentinels with discriminated unions: `PresentWatermark` adds `never`, `PresentEvidenceInvalidation` is `never | at(...)`, `AskEvidenceInvalidation` uses the same watermark union; branch `publish.ts` on `kind`; delete the zero-caller `presentEvidenceInvalidatedAt`.
- [x] 1.3 Convert the eight grab-bag types to unions without changing wire JSON: `WorkspaceCasesRow`, `ProjectionPublishState`, `CashflowPeriodInput` (margin XOR COGS), `CashflowStrategySummary` (recovered carries its period), `ResolveRunResult`, `EnterSessionResult`, `CliCommand`, `RunGateResult` (leaf vs aggregate); update producers/fixtures as compile-time proof.

## 2. One `assertNever`, code owners and host-service facade

- [x] 2.1 Keep one `assertNever(value, context)` in `src/shared/contracts.ts`, re-export it from `lib/value.ts`, and add exhaustion at `fsFailureClauseOf`, `process.ts` `summaryOf` (narrowed `PhaseEntry.id: RunPhase`) and `stage-spine.ts` `currentStage` (known-phase guard).
- [x] 2.2 Move the 14 hardcoded `BIZSIM_WEB_*` strings in `hitl/egress.ts` into `BIZSIM_ERROR_CODES`; emitted code strings unchanged.
- [x] 2.3 Add `host/host-services.ts` with the narrow service shapes and `getHostService(ctx, name)`; replace the `isRecord(...) ? ... as Service : null` casts in `host/workspace.ts` and `cockpit/routes.ts`, collapsing their duplicate service interfaces.

## 3. Dead API deletion

- [x] 3.1 Delete `deriveCurrent`/`NEXT_ACTION` from `state.ts`, remove their three test dependencies, and update the `module-surface` pin; delete `invalidatePresentEvidence`, `CaseRootPath`, `WorkspaceRootPath`, `IngestFileStatus` and the other zero-reference exported types.
- [x] 3.2 Remove the ghost `state.parent_run` read (keep the pinned `parentRun: null` wire slot); leave `isSupportedSchemaVersion` and all `< v7` paths untouched.

## 4. Tests and mutant sites

- [x] 4.1 Add `tests/contracts/state-truthful-types.spec.ts`: compile-time union assertions with `@ts-expect-error` for rejected mixed shapes, single-`assertNever` identity, `BIZSIM_ERROR_CODES` coverage / no hardcoded egress literals, `getHostService` degradation, `ArtifactSink` class routing, and the `never` ask-invalidation variant; register it in `tests/contracts/README.md`.
- [x] 4.2 Update the existing suites for the new unions/sentinels and deleted APIs (`present-receipt`, `guard-contract`, `multi-period-cashflow`, parity/situation fixtures, `state.e2e`, `phase-graph`, `state-sequence-invariants`, `module-surface`).
- [x] 4.3 Sync mutation sites: M34 now targets shared `assertNever`; M46 is re-anchored to the current projection route after the previous change's no-run branch; changed-file mutant `from` sites validate (19/19).

## 5. Sighting

- [x] 5.1 Real entry: `tests/contracts/state-truthful-types.spec.ts` builds a fresh `quick_review` run with a malformed `basis/basis.json`, reads `buildProjection(...).errors` vs `readErrors`, exercises `getHostService` over `ctx.get`, and `readAskInvalidation` over a corrupt marker; the wire snapshot (`projection-wire-contract.spec.ts`) and the parity/situation suites stayed green.
- [x] 5.2 Falsifier: temporarily send `noteContent` to `readErrors`; `tests/contracts/state-truthful-types.spec.ts` failed (`1 failed | 4 passed`) on the error-class assertion; restored → 5/5 green. Union falsifiers are compile-time (`@ts-expect-error` cases fail `pnpm typecheck` if the rejected shape becomes legal).
- [ ] 5.3 Final verification & archive on master

## Delivery Record

- 外部行为: no wire JSON, gate verdict, CLI output, exit code or legacy (`v7..v14`, `< v7`) read changes. Internally, projection failure classes are carried as `{ readErrors, gateErrors }` instead of an expando, invalidation watermarks use a `never` union instead of `MAX_SAFE_INTEGER`, the eight runtime-state types only admit their real shapes, the 14 web policy codes are owned by `BIZSIM_ERROR_CODES`, host services go through one validated facade, and zero-caller APIs/types were deleted. `parentRun` stays in the wire payload as `null`.
- 影响面: `packages/bizsim-pack/src/shared`, `packages/bizsim-pack/src/shared/methods`, `packages/bizsim-pack/src/lib`, `packages/bizsim-pack/src/lib/methods`, `packages/bizsim-pack/src/cockpit`, `packages/bizsim-pack/src/client/contract`, `packages/bizsim-pack/src/client/decision`, `packages/bizsim-pack/src/client/intake`, `packages/bizsim-pack/src/host`, `packages/bizsim-pack/src/hitl`, `packages/bizsim-pack/scripts/bsim`, `packages/bizsim-pack/src/README.md`, `tests/contracts`, `tests/hitl`, `tests/lib`, `checks/mutants/run.ts`, `openspec/changes/state-truthful-types`, `_backlog/issues/2026-12-27-shape-runtime-contracts.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: compile-time type unsoundness or union/fixture drift; projection read-vs-gate error classification regression; sentinel fail-closed semantics; host-service degradation; wire snapshot drift; mutation-site drift.
- 选层理由: `pnpm typecheck` is the only layer that sees the union constructiveness and the `@ts-expect-error` rejected shapes; the targeted in-process suites run the real producers (`buildProjection`, `readAskInvalidation`, `runGate`, `getHostService`) and the wire snapshot catches byte drift. A browser probe or CLI replay cannot see the type-level assertions and is blind to the internal owners.
- 台阶: n/a
- 实际跑了什么: `pnpm typecheck` PASS; `pnpm openspec:check` (after filling this change); `pnpm verify:fast` once; targeted `pnpm vitest run` suites: `tests/lib/cockpit/{projection-v9,projection-wire-contract,cockpit-process,round2-projection-truth}.spec.ts` 4 files / 56 tests PASS; `tests/lib/evidence/present-receipt.spec.ts` + `tests/hitl/guard-contract.spec.ts` 13 tests PASS; `tests/lib/delivery/publish.spec.ts` + `tests/lib/run/{round2-rerun-transaction,round1-protocol-evidence}.spec.ts` 41 tests PASS; `tests/lib/method/multi-period-cashflow.spec.ts` 13 tests PASS; `tests/hitl/egress.spec.ts` 35 tests PASS; `tests/lib/host/{host-workspace,host-workspace-edge-paths,round7-host-fences}.spec.ts` 52 tests PASS; `tests/lib/cockpit/{routes-contract-hardening,routes-adversarial,cockpit-cases.e2e,cockpit-process,round1-cockpit-truth-boundaries,round2-projection-truth}.spec.ts` 122 tests PASS; `tests/lib/run/{state.e2e,phase-graph,state-sequence-invariants}.spec.ts` + `tests/contracts/module-surface.spec.ts` + `tests/lib/gates/gates.spec.ts` 57 tests PASS; `tests/contracts/{cockpit-surface-parity,situation-engine}.spec.ts` 12 tests PASS; new `tests/contracts/state-truthful-types.spec.ts` 5 tests PASS; mutant-site validation script: 19/19 changed-file mutant `from` sites present.
- 证据坐标: `tests/contracts/state-truthful-types.spec.ts`, `tests/lib/cockpit/projection-wire-contract.spec.ts`, `tests/hitl/guard-contract.spec.ts`, `tests/lib/evidence/present-receipt.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/module-surface.spec.ts`, `checks/mutants/run.ts` M34/M46, `openspec/changes/state-truthful-types/design.md` §3–§7.
- 先红检查: new assertions are characterization of the equivalence refactor (no pre-change behaviour red). Falsifier run: routing `noteContent` to `readErrors` made `tests/contracts/state-truthful-types.spec.ts` fail 1/5 (`a content-shape complaint belongs to gateErrors`), then restored 5/5 PASS. Rejected union shapes are guarded by `@ts-expect-error` in the same suite (typecheck fails if they become legal).
- 未执行的检查: `pnpm verify:closeout` and full `pnpm test` — the lead runs verify:closeout after review (lead directive); full `pnpm test:mutants` — not run per lead directive (only mutant-site validation plus M34/M46 sync); `pnpm test:page` / `test:page:dsh` / `test:client:whole` — no layout or browser-visible change; no live model run.
- 删除项: `deriveCurrent`, `NEXT_ACTION`, `invalidatePresentEvidence`, `presentEvidenceInvalidatedAt`, `CaseRootPath`, `WorkspaceRootPath`, `IngestFileStatus`, the zero-reference exported types `PaceId`, `EvidencePrefId`, `OutputFormatId`, `PanelVerdictBucket`, `ConfidenceBucket`, `StageId`, `StoreEntry`, `CommonStyleProps`, `BasisItemInput`, `WhatIfScenarioInput`, the ghost `state.parent_run` read, the duplicated `assertNever` in `lib/value.ts` (re-export only), the duplicated host-service interfaces/casts in `workspace.ts`/`routes.ts`, the `string[] & { gate }` expando casts in `projection.ts`/`projection-enrichment.ts`, the three `deriveCurrent` test cases, and the 14 hardcoded egress code literals.

## Deviation Register

- deviation: `pnpm verify` / `pnpm test` / `pnpm test:mutants` / `pnpm verify:closeout` were not run in this subagent because the lead explicitly directed keeping iteration to targeted vitest + typecheck + `pnpm openspec:check` + one `pnpm verify:fast` and said they run verify:closeout after review; accordingly `未执行的检查` names them.
- deviation: M46 was already stale at HEAD (the previous change added the projection no-run branch without re-anchoring it); this change re-anchored it while touching the same file. M34 moved to the new shared `assertNever` owner.
- deviation: `ProjectionLineage.parentRun` (wire field) was retained as constant `null` instead of removing it, because it is part of the pinned wire snapshot and has no runtime consumer; only the ghost `state.parent_run` read is deleted.
- deviation: both/neither `gross_margin`/`cogs` is now rejected in `parsePeriodInputs` (same message text) instead of later in `evaluateCashflowModel`; the evaluator keeps its runtime guard for direct callers.
