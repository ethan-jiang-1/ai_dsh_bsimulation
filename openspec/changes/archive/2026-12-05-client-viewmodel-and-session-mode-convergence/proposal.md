# Proposal: client-viewmodel-and-session-mode-convergence

## Why

[2026-12-05-ui-ux-regression-prevention](../../../../_backlog/_archive/research/2026-12-05-ui-ux-regression-prevention/README.md) found that ~67% of Wave 3 UI/UX regressions stemmed from three duplicated client ownership points:
1. Five client surfaces (`brief.mjs`, `decision-studio.mjs`, `process.mjs`, `ambient.mjs`, `viewer-lock.mjs`) independently interpreted `projection`, `processDetail`, `studioDetail`, `readiness`, `legacy`, `conditions`, and `ask.hitl`.
2. Session capability boundaries (`blank_intake`, `live_case`, `readonly_viewer`, `readonly_resumable_hitl`) were inferred via scattered `session.blank` / `readonly` conditionals across components.
3. `cases.mjs` and `intake-actions.mjs` duplicated inline busy/timeout/stale-response plumbing instead of sharing a single `createLatestAction` primitive in `async-guard.mjs`.

## 可观察断言

- 入口: `Brief`, `Decision Studio`, `Process`, `Ambient`, `Cases`, `ImportFolderEntry`, and `viewer-lock` inside DSH client UI
- 看到: Every surface reads session capabilities and case presentation status from `deriveSessionMode` / `sessionCapabilities` / `deriveCaseViewModel`, and async folder picking/importing shares `createLatestAction` with bounded timeout and latest-wins suppression.
- 反例: Mutate `readonly_resumable_hitl` capability or `canShowRecommendation` in `packages/bizsim-pack/src/client/view-model.mjs` — `cockpit-view-model.spec.mjs` and `M60`/`M61` in `checks/mutants/run.mjs` fail red.

## What Changes

- Add `packages/bizsim-pack/src/client/view-model.mjs` (`<= 400` lines) defining the closed 4-state `SessionMode` capability matrix (`blank_intake | live_case | readonly_viewer | readonly_resumable_hitl`) and unified `deriveCaseViewModel`.
- Wire `surfaces/brief.mjs`, `surfaces/decision-studio.mjs`, `surfaces/process.mjs`, `surfaces/ambient.mjs`, and `surfaces/viewer-lock.mjs` to consume `view-model.mjs` while preserving all external cockpit contracts.
- Extend `packages/bizsim-pack/src/client/async-guard.mjs` with `createLatestAction({ timeoutMs })` and adopt it in `surfaces/cases.mjs` and `surfaces/intake-actions.mjs`.
- Add `tests/contracts/cockpit-view-model.spec.mjs` and register mutants `M60`/`M61` in `checks/mutants/run.mjs`.
- 明确不做：Does not alter host HTTP projection JSON schemas (`src/cockpit/`), add new `inject` keys, or loosen existing `coverage-baseline.json` entries.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/view-model.mjs`, `packages/bizsim-pack/src/client/async-guard.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-view-model.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/README.md`, `checks/mutants/run.mjs`, `checks/quality/coverage-baseline.json`, `checks/test/suite-census.json`
- Compatibility: Internal client convergence (`x-conforms-to: cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues`); external UI behavior and projection endpoints remain 100% compatible.
- Acceptance: `pnpm build:client`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:mutants`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-05-client-viewmodel-and-session-mode-convergence`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single ViewModel module, its client surface consumers, `createLatestAction` async primitive, and targeted mutants form one atomic convergence seam.
- not_split_because: Splitting `view-model.mjs` creation from consumer wiring would leave the duplicated surface branches live.
- landing_order: 1. client-viewmodel-and-session-mode-convergence

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/view-model.mjs`, `packages/bizsim-pack/src/client/async-guard.mjs`
- seam: ui
- bounded question: Can one pure client ViewModel + closed 4-state `SessionMode` matrix + `createLatestAction` replace duplicated truth and lock logic across all cockpit surfaces without regressions?
- adjacent contracts: `cockpit/projection`, `platform/host-boundary`
- evidence seam: `tests/contracts/cockpit-view-model.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `M60`/`M61` in `checks/mutants/run.mjs`
- not in scope: Server-side projection payload redesign or moving `.mjs` client code to TypeScript
- triggered policies: `docs/engineering/testing.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/client-viewmodel-and-session-mode-convergence/`
- discovery entry: `packages/bizsim-pack/src/client/README.md`
- earliest capture layer: `tests/contracts/cockpit-view-model.spec.mjs`
