# Design

## Context

- Checked rejected: `R-030`, `R-041`, `R-046`, `R-052`, `R-053`
- Touched plane: deterministic software plane (test harnesses, browser DOM probe, local pre-push hook, and testing docs; zero shipped product runtime changes).
- Iron law: `vendor/dsh/` is strictly read-only; we parse its existing `.ts`/`.tsx` contract files read-only via root `typescript` and mount its compiled runtime via `TestClient.start`.

## Goals / Non-Goals

- **Goals**:
  1. Catch nonexistent DSH `ui-primitives` icon/component references and nonexistent DSH client service methods / wrong required argument counts in milliseconds during `pnpm test:spec`.
  2. Exercise all high-risk BizSim interactive UI/UX journeys inside real 66-plugin `TestClient.start` (`dsh-whole-client.vitest.ts`) and run it automatically in `tools/dev/hooks/pre-push`.
  3. Catch 390px narrow-viewport composer toolbar overflow, pairwise button overlap, and popover clipping programmatically in `probes/e2e/dom-replay.mjs` (plus a deterministic negative unit test).
  4. Codify the no-new-fake-stub rule in `docs/engineering/testing.md`.
- **Non-Goals**:
  - Do not modify `packages/bizsim-pack/src/**` or `vendor/dsh/`.
  - Do not flip `--noImplicitAny true` globally (`R-030`).
  - Do not move optional DSH services into top-level `inject` (`R-041`).
  - Do not run Chrome inside `pnpm test` (`R-046`).

## Decisions

1. **Read-only TypeScript AST extraction against `vendor/dsh` sources (zero CSS loader hacks, zero new dependencies)**:
   - Direct Node ESM import of `vendor/dsh/packages/client/ui-primitives/src/index.ts` fails on `.module.css`. Instead, our spec uses root `typescript` (`ts.createSourceFile`) to collect real exported symbol names from `vendor/dsh/packages/client/ui-primitives/src/{index.ts,icons/index.tsx}` and real method signatures (names + minimum required parameter counts) from `vendor/dsh/packages/client/{ui-layout,ui-conversation,ui-sidebar-right,ui-workspace,ui-command,ui-shortcuts,locale}/src/**/*.ts`.
   - It then parses every `.mjs` file under `packages/bizsim-pack/src/client/` via `ts.createSourceFile` to validate every `dshIcon('...')`, `PRIMITIVES.<prop>`, and DSH service method invocation (`layout.*`, `inputActions.*`, `sidebarRight.*`, `sidebarRightTabs.*`, `uiWorkspace.*`, `commandUi.*`, `shortcuts.*`).
   - We also verify `packages/bizsim-pack/src/index.js` `Config` schema accepts real DSH Cordis config payloads (`credentials.inherit`, `credentials.sourceHome`, `defaultWorkspace.env` object).
2. **Multi-journey `dsh-whole-client.vitest.ts` + `pre-push` gating**:
   - Keep `dsh-whole-client.vitest.ts` fast (~5-8s) by reusing real `TestClient.start` + `RemoteMock` + fetch stubs with realistic DSH `InputFacade` / `LayoutController` / `ui-primitives` components mounted directly in jsdom.
   - Add `pnpm test:client:whole` to `tools/dev/hooks/pre-push` right after `pnpm test:mutants` (`R-053`).
3. **Single-Chrome `composerNarrow390` geometry view in `probes/e2e/dom-replay.mjs`**:
   - Reuse the existing single headless Chrome CDP session (`chromeSpawns: 1`) to render a `390×820` `[data-composer-card]` containing DSH native left controls (`+`, permission button) alongside real BizSim `QuickstartDock`, `ImportFolderEntry`, `SettingsEntry`, and an open `.bsim-pace-menu` under real `SURFACE_CSS` + `THEME`.
   - Export pure geometry-evaluation helper (`evaluateComposerGeometry`) or check helper so `tests/checks/e2e/` can prove red on injected overlap/overflow/clipping fixtures without needing Chrome in `pnpm test` (`R-046`).

## Alternatives

- **Global `--noImplicitAny true` in `static-shapes`**: rejected (`R-030` — massive churn across 136 files without proving real `vendor/dsh` export alignment).
- **Running Playwright/Chrome inside `pnpm test`**: rejected (`R-046` — breaks browser-free `pnpm test` contract and slows inner loop).
- Promote to openspec/rejected/: no (existing R-030, R-041, R-046, R-052, R-053 already cover these guardrails)

## Risks / Trade-offs

- Upstream `vendor/dsh` file restructures on a future pin bump could move a `.ts` source path read by the AST spec: mitigated by explicit existence assertions so any path move fails loudly with an actionable path message rather than passing vacuously (`CHARTER.md` §3).
- `pre-push` adds ~5s for `test:client:whole`: acceptable compared to `test:coverage` + `test:mutants` (~120s).

## Migration Plan

none
