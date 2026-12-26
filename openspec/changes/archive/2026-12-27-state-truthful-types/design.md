# Design

## Context

The v14 state and gate layer already has closed vocabularies (`RUN_PHASES`, `RUN_STATUSES`, `RunGateResult`) but a handful of places still describe a runtime fact with optional fields or a sentinel:

- `cockpit/projection.ts` passes one `string[]` through ~20 helpers while the real projection has two classes of failure (unreadable artifact vs content/gate complaint); it hangs a `gate` sibling list on that array as an expando, and `projection-enrichment.ts` repeats the cast.
- `present-receipt.ts` and `ask-receipt.ts` encode "invalidate everything" as `Number.MAX_SAFE_INTEGER` for `at` and `maxSeq`; `publish.ts` tests that sentinel directly.
- `WorkspaceCasesRow`, `ProjectionPublishState`, `CashflowPeriodInput`, `CashflowStrategySummary`, `ResolveRunResult`, `EnterSessionResult`, `CliCommand` and `RunGateResult.legacy` allow states the producers never make (e.g. both `run` and `error`, both margin and COGS, legacy boolean and legacy name list in one field).
- `assertNever` is declared in both `shared/contracts.ts` and `lib/value.ts`; `egress.ts` hardcodes 14 `BIZSIM_WEB_*` codes that are missing from `BIZSIM_ERROR_CODES`; `host/workspace.ts` and `cockpit/routes.ts` repeat `isRecord(raw) ? raw as Service : null` for the same host services.
- `deriveCurrent`/`NEXT_ACTION`, `invalidatePresentEvidence`, `presentEvidenceInvalidatedAt`, several unused types and the `state.parent_run` ghost read have zero consumers.

Touched DSH plugin plane: **deterministic software plane** (shared contracts, host/lib types, CLI argument typing, cockpit read model). No model-visible preset/skill/scaffold text changes.

- Checked rejected: R-002 (no pre-split package), R-003 (no third-party runtime dependency), R-028 (never auto-migrate or change `v7..v14` compatibility), R-030 (no big-bang `strictNullChecks` change) — none forbids this refactor; the change adds no dependency, no schema step and no compiler-flag update.

## Goals / Non-Goals

Goals: one truthful type for each runtime-state fact; the two artifact failure classes carried in a named object instead of an expando; no numeric sentinel for "never"; one shared `assertNever` with exhaustion at the switches that now have a closed domain; the 14 web policy codes owned by `BIZSIM_ERROR_CODES`; one `getHostService` boundary that validates the host service record; zero-caller APIs and dead types deleted.

Non-Goals: no `< v7` branch removal (still tested), no change to `isSupportedSchemaVersion(unknown)` (unreachable/`true` is intended), no schema or wire field change, no write-path atomicity (change 3) or shell seam (change 4), no new dependency, no `vendor/dsh` edits.

## Decisions

1. **`ArtifactSink` is an object, not an array with an expando.** `cockpit/projection.ts` owns `{ readErrors: string[]; gateErrors: string[] }`. `noteArtifact` sends a `GrammarError` to `gateErrors` and any other artifact read failure to `readErrors`; `noteContent` (known shape complaint) goes to `gateErrors`. Internal helpers take the sink; `process.ts`/`cases.ts` (one-list callers) wrap with `artifactSink(errors)`, whose two fields are the same array so the old "all errors together" behaviour is unchanged. `projection-enrichment.ts` imports the type instead of casting.
2. **No sentinel for "never".** `PresentWatermark` gains a `never` variant; `PresentEvidenceInvalidation` becomes `{ kind: 'never' } | { kind: 'at'; at; sessionId; watermark }`; `AskEvidenceInvalidation` becomes the same shape with `iteration` and `retiredCallIds` and reuses `PresentWatermark` for its `maxSeq` (seq / since_rerun / never). A corrupt marker or invalid timestamp is `{ kind: 'never' }`; an invalid `max_seq` is the per-session `never` watermark, preserving the old time-based check for other sessions and for receipts without a sequence. `publish.ts` branches on `kind`; the `at === MAX_SAFE_INTEGER` early refusal maps to the same message. `presentEvidenceInvalidatedAt` (zero callers) is deleted.
3. **Constructive unions replace the optional grab-bags, without wire changes.**
   - `WorkspaceCasesRow`: normal/default workspace row | legacy-run row | run-set row | error row; every branch carries the fields its consumer reads as optional `undefined` on the others.
   - `ProjectionPublishState`: `published: true` + `acceptedWorkingView: true`, or `published: false` + `closedUnpublished: boolean`; the producer returns literal branches in the same key order so the wire snapshot stays byte-identical.
   - `CashflowPeriodInput`: gross-margin branch XOR COGS branch; `parsePeriodInputs` now rejects a both/neither period at the parse boundary with the same message; `resolvePeriodGrossProfit` keeps its runtime guard for direct callers.
   - `CashflowStrategySummary`: a `recovered` payback carries a numeric `payback_period`; the other kinds carry `null` (`CashflowPaybackClassification`). `summarizeCashflowSeries` returns a correlated branch.
   - `ResolveRunResult`: `{ run, source }` or `{ error, runs }`.
   - `EnterSessionResult`: bound/viewed run, reset workspace, or refusal; `run`/`retired`/`reset`/`error`/`code` remain readable (optionally `undefined` on the other branches).
   - `CliCommand`: a handler-bearing command (may also own subcommands) or a subcommand group; `research` stays the branch that has both.
   - `RunGateResult`: `RunGateLeafResult` (`legacy?: boolean`, no `parts`) vs `RunGateAggregateResult` (`parts: NamedGateResult[]`, `legacy: string[]`).
4. **One `assertNever`.** It lives only in `src/shared/contracts.ts` with a context label; `lib/value.ts` re-exports it (so `value.mjs` keeps its surface) and `fsFailureClauseOf` switches on a local `FsFailureCategory` variable with an explicit `unknown` case before `assertNever`. `process.ts` narrows `PhaseEntry.id` to `RunPhase` (the producer maps `PHASES`) and defaults `summaryOf` to `assertNever`; `stage-spine.ts` checks `isRunPhase` before the closed switch and keeps `-1` for an unknown wire phase.
5. **Error codes.** Add the 14 missing `WEB_*` keys to `BIZSIM_ERROR_CODES` and replace every hardcoded string literal in `hitl/egress.ts` with the constant. The emitted code strings are unchanged.
6. **Host service facade.** New `host/host-services.ts` holds the narrow service interfaces and `HostServiceMap`; `getHostService(ctx, name)` calls the existing `hostService` once, checks `isRecord` once and returns the typed facade or `null`. Callers still check the method they need (a partial service degrades as before). `workspace.ts` and `routes.ts` drop their duplicate service interfaces and all `as` casts around `hostService`. The 2 direct `ctx.get('workingDirectory')` reads in `workspace.ts` go through the same helper inside their existing try/catch.
7. **Dead API deletion (zero-reference verified with `rg`).** Remove `deriveCurrent`/`NEXT_ACTION` from `state.ts` and the three tests that only used them; drop the `deriveCurrent` token from the `module-surface` pin; delete `invalidatePresentEvidence`, `presentEvidenceInvalidatedAt`, `CaseRootPath`, `WorkspaceRootPath`, `IngestFileStatus` and the other zero-reference exported types (`PaceId`, `EvidencePrefId`, `OutputFormatId`, `PanelVerdictBucket`, `ConfidenceBucket`, `StageId`, `StoreEntry`, `CommonStyleProps`, `BasisItemInput`, `WhatIfScenarioInput`). Replace the `state.parent_run` ghost read with the constant `null` for the retained wire field (`ProjectionLineage.parentRun` is in the pinned snapshot).
8. **Mutation sites.** M34 now targets the shared `assertNever`; M46's stale site (the projection route gained a no-run branch in the previous change) is re-anchored to the current block. Both are in files this change touches.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | unchanged; union rows carry the same fields | unchanged; projection wire bytes identical | unchanged; cashflow summary reads the same fields | unchanged; `ArtifactSink` routing preserves errors vs readErrors | unchanged; no settings/write path change |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| DSH host services (`agents`, `workingDirectory`, `workspaceRegistry`, `sessionQuery`, `agentPresets`, `connection`) read through `ctx.get` | existing interfaces kept structural; no `vendor/dsh` change | optional service still degrades to `null`; callers still check the method |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection — the host-service tests and projection error-class test cover them
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery) — no concurrency path changed
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap — no CSS/layout change
- [x] Keyboard Enter / Escape focus retention verified — no keyboard path change

## Alternatives

- **Keep the `string[] & { gate }` expando and only add a type**: the hidden side-channel stays invisible to helpers and easy to forget; the object makes the two classes mandatory to handle. One-list callers get a one-line shared-array adapter instead of a new branch.
- **Add a `kind` discriminant to the wire rows/publish state**: clearer switches but changes the legal JSON and the pinned wire snapshot; rejected because this change is an equivalence refactor. The union is structural over the existing fields.
- **Drop `ProjectionLineage.parentRun`**: no consumer, but it is in the pinned wire snapshot; keep the field as the constant `null` and only delete the `state.parent_run` read.
- **Keep `RunGateResult.legacy` as `boolean | string[]`** and rely on `Array.isArray`: the ambiguity is exactly the grab-bag; leaf vs aggregate union makes the field type follow the result shape while the CLI's runtime checks stay.
- **Send all errors to one list or delete the read/gate split**: would lose the "a file could not be read" truth the cockpit page uses; rejected.
- **Teach every helper to accept `string[] | ArtifactSink`**: a union parameter would duplicate the split semantics in every call; one adapter covers the two one-list callers.
- **Introduce a schema library for the unions**: would violate R-003; compile-time unions plus the existing runtime guards are enough.
- **Delete `< v7` branches while touching the types**: explicitly out of scope (R-028, 9 tests / 10 fixtures depend on the legacy behaviour).
- Promote to openspec/rejected/: no (local design trade-offs already covered by R-003/R-028; no new durable rejection)

## Risks / Trade-offs

- [Stricter union types break existing literals/tests] → typecheck drives the fixtures; every updated fixture stayed semantically equivalent; the new `state-truthful-types.spec.ts` pins the accepted members and uses `@ts-expect-error` for the rejected mixed shapes.
- [`ProjectionPublishState` branch literals alter JSON key order → wire snapshot drift] → the producer emits the same key order in both branches and `projection-wire-contract.spec.ts` stayed green.
- [`getHostService` only validates `isRecord`; a malformed service method could be lost] → identical to the previous inline check; callers still guard each method, so partial/falsey services behave as before.
- [Sentinel union could change fail-closed timing for `invalidated_at` / `max_seq`] → `never` reproduces "invalidate all", the per-session `never` watermark keeps the old time-based path for other sessions and null seq, and the guard-contract/publish suites passed.
- [`parsePeriodInputs` now throws earlier for both/neither margin] → same message text and the existing `multi-period-cashflow` suite passed; direct evaluator callers still hit the runtime guard.
- [Mutation sites: M34 path changed and M46 was already stale at HEAD] → both re-anchored; `--changed-since` site validation finds no stale `from` in changed files. Full mutant matrix is left to closeout/CI.

## Migration Plan

none: no existing run, profile, state schema, wire payload or main-spec identity moves; `v7..v14` and `< v7` read paths are untouched.
