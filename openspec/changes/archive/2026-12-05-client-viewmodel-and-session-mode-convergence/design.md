# Design

## Context

- Deterministic software plane in `packages/bizsim-pack/src/client/`: converges projection/status/HITL/error/readonly logic behind `view-model.mjs` and standardizes race/timeout guards in `async-guard.mjs`.
- Checked rejected: `R-037` (read-only HTTP projections only, What-If strictly draft-only in memory), `R-041` (no optional service added to top-level `inject`), `R-043` (`src/client/` remains clean ESM bundled via `rolldown`, single module <= 400 lines), `R-053` (no baseline relaxation in `checks/quality/coverage-baseline.json`).

## Goals / Non-Goals

- Goals: Single `deriveSessionMode` + `sessionCapabilities` + `deriveCaseViewModel`; unified `createLatestAction({ timeoutMs })`; keep every module `<= 400` lines; pass all SSR, 66-plugin Vitest, Chrome `surfaceMatrix`, and mutant checks.
- Non-Goals: Changing host `/bizsim/projection` payloads (`src/cockpit/`) or adding runtime dependencies.

## Decisions

1. **Closed 4-state `SessionMode` capability matrix (`view-model.mjs`)**: `SESSION_MODES = ['blank_intake', 'live_case', 'readonly_viewer', 'readonly_resumable_hitl']`, returning frozen capability booleans (`readonly`, `lockComposer`, `canDraft`, `canResumePendingHitl`, `showIntakeStrip`), failing closed to `readonly_viewer` on unknown modes.
2. **Single `deriveCaseViewModel` with container vs implicit-doc boundary**: Containers (`Brief`, `DecisionView`, `CaseProgressDock`, `SessionHeaderChip`, `briefNotReady`) never display `recommendation` unless `!legacy && readinessState is ready|ready_with_gaps`. Standalone document helpers (`briefDocument`, `decisionDocument`) pass `allowImplicitReadiness: true` only after container gating. `ask` stays an object while `pendingAsk` holds the `not_ready` resumable ask (`null` when `blocked`).
3. **Synchronous-dispatch `createLatestAction({ timeoutMs })` in `async-guard.mjs`**: Invokes `taskFn({ isCurrent, token })` synchronously on call (preserving UI click -> RPC immediacy), bumps generation/sequence on rapid retries or `cancel()`, clears timers on settle, and suppresses stale resolutions/rejections.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` | workspace cases | no-case / onboarding | no-case | no-case | unlocked (`showIntakeStrip: true`) |
| `live_case` (`ready` / `ready_with_gaps`) | active linked | recommendation + ask + gaps | full What-If + sensitivity | phases + conditions | unlocked (`canDraft: true`) |
| `readonly_viewer` (`not_ready` + `blocked` / no HITL) | stale / unlinked or linked | `briefNotReady` (`canDraft: false`, no rec) | `briefNotReady` | phases / degraded banner | locked via `conversation.blocks` |
| `readonly_resumable_hitl` (`not_ready` or `ready` + pending HITL) | pending HITL tag | `viewer.resumePendingInChat` CTA | `viewer.resumePendingInChat` CTA | pending HITL rows | locked (`canResumePendingHitl: true`) |
| `legacy` / `error` | legacy / unreadable | legacy `FINAL` link / error `StateBox` | legacy `FINAL` link / degraded banners | degraded banner (`process.error` / `d.errors`) | unlocked unless run-bound viewer |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` + `conversation.blocks` + `directoryPicker` | `dsh-whole-client.vitest.ts` + `dsh-client-contracts.spec.mjs` | `blocks.set(id, { reason })` lock/release tracks closed `SessionMode`; `directoryPicker` triggers synchronously inside click handler |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection (`cockpit-view-model.spec.mjs` + `dom-replay.mjs` `surfaceMatrix`)
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery in `createLatestAction`)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (`pnpm test:page`)
- [x] Keyboard Enter / Escape focus retention verified (`surfaceMatrix` Chrome CDP)

## Alternatives

- Scattering compatibility wrappers inside each surface file — rejected because it keeps duplicated precedence rules alive and invites future Wave 3 drift.
- Promote to openspec/rejected/: no (internal client ViewModel and SessionMode convergence within existing `cockpit/ui` contract)

## Risks / Trade-offs

- Introducing `view-model.mjs` adds one ESM module to coverage tracking; handled by adding a strict `maxUncovered` cap (`<= 4`) in `checks/quality/coverage-baseline.json` without loosening any existing baseline.

## Migration Plan

none

## Open Questions

none
