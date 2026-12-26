# Proposal: state-truthful-types

## Why

The runtime-state types still hide their real shape: `cockpit/projection.ts` hangs a `gate` partner list on a `string[]` expando, the rerun invalidation watermark uses the `Number.MAX_SAFE_INTEGER` sentinel, and `WorkspaceCasesRow`, `ProjectionPublishState`, `CashflowPeriodInput`, `CashflowStrategySummary`, `ResolveRunResult`, `EnterSessionResult`, `CliCommand` and `RunGateResult.legacy` carry optionals and booleans that say two things at once. The same period can carry both `gross_margin` and `cogs`, a resolved run can look like a refusal with a leftover `run`, and nine public returns are typed as a flat optional grab-bag. `assertNever` is declared twice, `egress.ts` hardcodes 14 `BIZSIM_WEB_*` strings beside `BIZSIM_ERROR_CODES`, `host/workspace.ts` and `cockpit/routes.ts` re-validate the same host service with `isRecord(...) ? ... as X : null` at every call, and zero-caller APIs (`deriveCurrent`/`NEXT_ACTION`, `invalidatePresentEvidence`, several unused types, the ghost `state.parent_run` read) are still on the public surface.

This is change 2/4 of issue `2026-12-27-shape-runtime-contracts` (`state-truthful-types`), the class-contract, `skip_specs` refactor the design (`2026-12-27-shape-runtime-contracts-design.md` §2) scoped to constructive runtime-state types and dead-API deletion. It conforms to the existing `cockpit/projection`, `platform/host-runtime` and `run/protocol` requirements; no behaviour or wire JSON changes.

## 可观察断言

- 入口: `GET /bizsim/projection`, `bsim check <runDir> --gate <gate|all>`, `POST /bizsim/session/enter` and the sleep-safe `buildProjection` / `runGate` / `resolveRunForSession` calls behind them.
- 看到: the same legal JSON, exit codes and gates as before, but the state types now admit only their real shapes (`{ readErrors, gateErrors }` instead of the `string[]` expando, `never` variants instead of `MAX_SAFE_INTEGER`, success/refusal or leaf/aggregate unions) and the duplicated error codes, `assertNever`, host-service casts and dead exports are gone.
- 反例: route a grammar/content error to `readErrors` (the new ArtifactSink contract test goes red), reintroduce a `Number.MAX_SAFE_INTEGER` watermark or a boolean/optional mixed object (typecheck + the new union assertions go red), or leave a hardcoded `'BIZSIM_WEB_*'` literal in `egress.ts` (the `BIZSIM_ERROR_CODES` test goes red).

## What Changes

- `ArtifactSink` expando in `cockpit/projection.ts` (and its cast twin in `projection-enrichment.ts`) becomes `{ readErrors: string[]; gateErrors: string[] }`; grammar/content failures land in `gateErrors`, unreadable artifacts in `readErrors`; `artifactSink(errors)` keeps one-list callers (`process.ts`, `cases.ts`) on the same semantics.
- `Number.MAX_SAFE_INTEGER` sentinels become a discriminated `never` variant: `PresentWatermark` adds `never`, `PresentEvidenceInvalidation` is `never | at(...)`, and `AskEvidenceInvalidation` uses the same watermark union; corrupt/invalid markers keep their exact fail-closed semantics.
- The eight boolean/optional grab-bags become real unions without changing wire JSON: `WorkspaceCasesRow`, `ProjectionPublishState`, `CashflowPeriodInput` (margin XOR COGS), `CashflowStrategySummary` (recovered carries its period), `ResolveRunResult`, `EnterSessionResult`, `CliCommand` and `RunGateResult` (leaf vs aggregate).
- One `assertNever` in `src/shared/contracts.ts` (with its context label); `value.ts` re-exports it and `fsFailureClauseOf`, `process.ts` `summaryOf`, and `stage-spine.ts` `currentStage` gain exhaustive defaults.
- The 14 hardcoded `BIZSIM_WEB_*` strings move into `BIZSIM_ERROR_CODES`; `host/host-services.ts` adds the one-validate `getHostService()` helper and the workspace/routes service `as` casts are replaced by it (duplicate service interfaces collapse into one home).
- Dead APIs deleted: `deriveCurrent`/`NEXT_ACTION` (plus their three tests and the `module-surface` pin), `invalidatePresentEvidence`, `presentEvidenceInvalidatedAt`, `CaseRootPath`/`WorkspaceRootPath`/`IngestFileStatus` and the other zero-reference types, and the ghost `state.parent_run` read (the `parentRun: null` wire slot stays).
- 明确不做: no `< v7` branch removal, no `state.json` schema or `v7..v14` read change, no concurrency/atomicity work (change 3), no shell-seam work (change 4), no new runtime dependency (R-003), no `vendor/dsh` edits, no wire JSON field change.

## Capabilities

### New Capabilities

- none: this is an internal equivalence refactor; `.openspec.yaml` carries `skip_specs: true` and the three `x-conforms-to` refs (`cockpit/projection`, `platform/host-runtime`, `run/protocol`) instead of a delta.

### Modified Capabilities

- none: `cockpit/projection`, `platform/host-runtime` and `run/protocol` keep their requirements; only the TypeScript representation and the internal owners move.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/{contracts,ingest-contract,what-if}.ts`, `src/shared/methods/multi-period-cashflow.ts`, `src/lib/{ask-receipt,present-receipt,publish,state,check,value,paths,calc}.ts`, `src/lib/methods/multi-period-cashflow.ts`, `src/cockpit/{projection,projection-enrichment,process,cases,routes}.ts`, `src/client/contract/{stage-spine,types}.ts`, `src/host/{workspace,host-services}.ts`, `scripts/bsim/args.ts`, plus tests and `packages/bizsim-pack/src/README.md`.
- Compatibility: no legal response JSON, CLI output, gate result or legacy (`v7..v14`, `< v7`) read path changes; only compile-time shapes and internal owners do. `parentRun` stays in the wire payload as `null`.
- Acceptance: AC4 of the source issue — constructive unions and dead-API deletion with the `module-surface` pin and three `deriveCurrent` test files synchronised; `pnpm verify`, `pnpm test` and the mutation suite stay green; `ArtifactSink` expando and every deleted symbol have zero `rg` hits. Target iterating suites: `tests/contracts/state-truthful-types.spec.ts`, `tests/lib/cockpit/projection-wire-contract.spec.ts`, `tests/hitl/guard-contract.spec.ts`, `tests/lib/evidence/present-receipt.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/module-surface.spec.ts`, plus `pnpm typecheck` and `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-27-shape-runtime-contracts`
- change_count: 4
- this_change: 2/4
- carried_issues: none
- why_this_many: the source issue names four independent contract faces; this change takes the state/gate runtime type family (`run/protocol` + `run/gates` surface) without claiming a delta, while cockpit read contracts, write-path atomicity and the shell seam are separate capability boundaries.
- not_split_because: the expando, sentinel, grab-bag unions, duplicated assertNever, hardcoded codes, host-service casts and dead APIs are one "runtime facts have one truthful type/shape" contract family; they share the same type owners and are validated by one `typecheck` plus one contract suite.
- landing_order: cockpit-contract-truth → state-truthful-types → write-path-atomicity → shell-touch-seam

## Change Focus

- primary owner: runtime state/gate type declarations in `packages/bizsim-pack/src/shared/contracts.ts` with their host owners (`src/lib/`, `src/host/`, `src/cockpit/`)
- seam: state
- bounded question: can the same runtime-state facts (projection error classes, invalidation watermarks, result shapes) be represented as constructive unions without changing any wire JSON, legacy read or gate verdict?
- adjacent contracts: `cockpit/projection` (read model), `platform/host-runtime` (host service boundary), `run/protocol` (state writer contract), `run/gates` gate result consumers.
- evidence seam: `tests/contracts/state-truthful-types.spec.ts`, `tests/lib/cockpit/projection-wire-contract.spec.ts`, `tests/hitl/guard-contract.spec.ts`, `tests/lib/evidence/present-receipt.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/module-surface.spec.ts`, `checks/mutants/run.ts` M34/M46 sites.
- not in scope: `< v7` branch removal, `isSupportedSchemaVersion(unknown)` signature, write-path atomicity, shell seam, any wire/schema change or new dependency, and `vendor/dsh`.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/zero-approval-runtime.md`, `openspec/policies/simple-reliable-control.md`.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/contracts.ts` (shared unions/error codes/`assertNever`), `src/lib/{ask-receipt,present-receipt,publish}.ts` (watermarks), `src/host/host-services.ts` (host service facade)
- discovery entry: `GET /bizsim/projection`, `bsim check <runDir> --gate <gate|all>`, `POST /bizsim/session/enter`
- earliest capture layer: `pnpm typecheck` (union compile-time assertions) + `tests/contracts/state-truthful-types.spec.ts`
