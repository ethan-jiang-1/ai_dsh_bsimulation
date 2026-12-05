# Design

## Context

- Deterministic verification tooling, static type bridge, and UI contract test plane (`tools/backlog/prove-red.mjs`, `checks/types/`, `tests/contracts/`, `probes/e2e/dom-replay.mjs`, `tools/dev/hooks/pre-push`) plus a test-only strictness toggle in `packages/bizsim-pack/src/client/dsh-primitives.mjs`.
- Checked rejected: `R-030` (keep `.mjs` and incremental boundary checking instead of global strict big-bang), `R-041` (keep optional service `ctx.get` resolution), `R-046` (keep live Chrome out of `pnpm test`; run `dom-replay.mjs` on `pre-push` only for `client`/`cockpit` diffs), `R-052` (no `spawnSync` in `*.spec.mjs`; classify `dom-replay.mjs` in existing `entry` lane), `R-053` (no baseline loosening).

## Goals / Non-Goals

- Goals: Unblock Vitest and `dom-replay` in `prove-red`; catch DSH nested type/payload mismatches via `ts.createProgram` against `vendor/dsh`; establish cross-surface real-React parity, expanded 66-plugin journeys, and multi-surface 390px/1280px geometry+focus checks; document pre-merge UI/UX checklist and fake-stub freeze.
- Non-Goals: Refactoring client surfaces onto a unified ViewModel (Issue 2); editing `vendor/dsh/`; converting `.mjs` client modules to `.ts`.

## Decisions

1. **Multi-runner `prove-red.mjs`**: Dispatch on `regression.file` suffix/path (`*.vitest.ts` -> `vendor/dsh` `vitest run --config checks/test/whole-client.vitest.config.ts -t <title> <file>` with symlinked read-only `vendor/dsh` in the throwaway worktree; `probes/e2e/dom-replay.mjs` -> `node probes/e2e/dom-replay.mjs --only <title>`; default -> `node --test --test-name-pattern`).
2. **Real `vendor/dsh` TS boundary without touching `vendor/dsh` or `packages/bizsim-pack`**: Place `dsh-client-bridge.d.ts` and `tsconfig.client-bridge.json` under `checks/types/` importing `vendor/dsh/packages/client/*` and `vendor/dsh/packages/api/*` types directly, and compile positive/negative probes in-process with `ts.createProgram` inside `tests/contracts/dsh-client-contracts.spec.mjs` (zero `spawnSync` in spec lane, zero `host-boundary` violation).
3. **Fail-loud primitives switch**: Export `setStrictPrimitivesCheck(enabled)` in `packages/bizsim-pack/src/client/dsh-primitives.mjs` (defaults `false` in production; enabled explicitly via `beforeAll`/`afterAll` in `dsh-whole-client.vitest.ts`) so unknown `dshIcon` throws in integration tests without breaking production resilience.
4. **Horizontal invariant matrices**:
   - `cockpit-surface-parity.spec.mjs`: 11 canonical disk cases projected via real `buildProjection`/`buildProcessDetail`/`buildStudioDetail`/`readCases` and rendered via real `react` + `react-dom/server` across `CaseCard`, `Brief`, `Decision Studio`, and `Process` in `zh` and `en`.
   - `dsh-whole-client.vitest.ts`: 4 new real-66-plugin journeys (`Cases` evidence + readonly viewer lock + workspace-cwd reset; split-pane `openCockpitTab` dedup; `ExpertToolCard` real `PartialArguments`/`ToolResultNode.callTime`/`useSessionStatus`; `Settings` rollback + cross-tab patch).
   - `probes/e2e/dom-replay.mjs`: `--only <view>` + `surfaceMatrix` across 390×820 & 1280×800 checking `DshInput`, 390px overflow/overlap, and `AskOptions` `Enter`/`Escape` focus retention.

## Alternatives

- Rewriting `src/client/*.mjs` to `.ts/.tsx` immediately — deferred to avoid mixing bundler/loader/coverage churn with real-seam test construction while `.mjs` + `checks/types/` TS bridge achieves compile-time DSH boundary checking immediately.
- Promote to openspec/rejected/: no (local implementation design within existing `R-030`/`R-046`/`R-052`)

## Risks / Trade-offs

- Adding `ts.createProgram` in `dsh-client-contracts.spec.mjs` adds ~1–2s to `test:spec`; mitigated by keeping `tsconfig.client-bridge.json` tightly scoped (`skipLibCheck: true`) and sharing one program per test block.
- Path-scoped `pnpm test:page` in `pre-push` requires Chrome locally when touching `client`/`cockpit`; gracefully skipped when no frontend/cockpit files changed.

## Migration Plan

none

## Open Questions

none
