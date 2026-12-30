# Design

## Context

- Touched plane: deterministic software plane (browser client UI only; zero changes to model-visible agent plane, host routes, or `vendor/dsh/`).
- Checked rejected: `R-037` (read-only projections only; zero disk writes or `runs/` scanning), `R-038` (never replace composer or ship a shadow What-If modal — reuse real `WhatIfCausalLab` through `STUDIO_LAB_HOST_FACTORY`), `R-042` (`--dsw-*` + `color-mix()` tokens only, zero `#hex`, zero literal UI strings outside bilingual dictionaries), `R-043` (clean ES module graph bundled by `rolldown`, exporting only `{ apply, inject }`), `R-046` (browser-free contract tests in `pnpm test`; Chrome sweep stays in `probes/e2e/`).

## Goals / Non-Goals

- **Goals**:
  1. Replace the 6-block stacked wall in `GuidePage` with one unmistakable horizontal **5-gate hardcore pipeline rail** (`data-guide-pipeline="true"`, `data-guide-gate="1..5"`) + 3-specimen switcher (`bp-hardtech-mfg`, `bp-ai-saas-launch`, `bp-chain-expansion`, merged dynamically with `/bizsim/specimens`).
  2. Keep every gate artifact **100% data-driven** from `ProjectionData` + `StudioData` so any future 14-gate-verified `what-if v2` specimen dropped into `packages/bizsim-pack/specimens/<id>/` renders all 5 gates automatically without bespoke JSX or hardcoded formulas.
  3. Keep `intake/` strictly decoupled from `decision/` per `verify-client-domain-graph`: Gate 2 mounts `WhatIfCausalLab` via the existing `renderFactorySlot(STUDIO_LAB_HOST_FACTORY, { method, labProps })` prop passed from `registration.tsx`, and Gate 5 optionally expands the full read-only dossier via `renderSpecimenDossier`.
  4. Provide truthful fail-closed fallback (static 5-gate rules + fallback notice, zero `<input>` sliders) when a specimen fails validation or fetch is unavailable.
  5. Maintain WCAG AA contrast across light & dark DSH themes via `--dsw-*` + `color-mix()` tokens and overflow-free 390px/1280px responsive layout.
- **Non-Goals**:
  - Do not modify `vendor/dsh/`, host HTTP routes, `buildProjection`, `buildStudioDetail`, `WhatIfCausalLab` internals, or `SettingsTab`.
  - Do not introduce any case-creation or draft-sending path from `GuidePage`.

## Decisions

1. **Deep module seam (`guide.tsx` + `guide-gates.tsx` inside `src/client/intake/`)**:
   - `guide.tsx` owns `createGuide`, `GuideFooter`, `GuidePage` shell (header, hero with direct return-to-chat CTA, 3-specimen case ribbon, 5-gate rail with `ArrowLeft`/`ArrowRight` + `Escape` handling, and honest boundary footer).
   - `guide-gates.tsx` owns pure, small, low-complexity data-driven renderers for Gates 1–5 (`GateBasisPanel`, `GateWhatIfPanel`, `GateRedTeamPanel`, `GatePanelSplitPanel`, `GateBriefPanel`) plus `GateStaticFallback` when `specimen.status !== 'ready'`.
   - Both files stay in the `intake` client domain unit and import only from `../contract/*` and pure isomorphic `../../shared/methods/what-if-causal.ts` (`compileCausalModel`, `evaluateCausalCompiled`) — zero cross-domain edge to `../decision/*`.
2. **Direct-to-Gate-2 entry on `guide.preview(specimenId)`**:
   - `createGuide` retains its exact external contract (`open()`, `preview(specimenId?)`, `back()`, `snapshot()`, `subscribe()`).
   - When `guide.open()` is called (footer / hero "How it works" link), `GuidePage` opens on Gate 1 (`拆依据 · 锁底牌`) while immediately fetching the active specimen (`useSpecimen(activeSpecimenId, true)`).
   - When `guide.preview(specimenId)` is called (Quickstart Card 3 / right-sidebar specimen link), `GuidePage` opens directly on Gate 2 (`What-If 因果引擎`), mounting the live interactive `WhatIfCausalLab` via `renderFactorySlot(STUDIO_LAB_HOST_FACTORY, ...)` immediately when `specimen.status === 'ready'`.
3. **Gate 3 live in-memory red-team stress recomputation**:
   - Reads real `projection.brief.against.red_team` (`failure_mode`, `kill_criterion`), `studio.model.causal.tornado`, and `studio.model.causal.monte_carlo.variance_contributions`.
   - Clicking the Gate 3 stress button (`data-guide-redteam-stress="true"`) derives worst-case overrides from the top 2 `tornado` rows against compiled `studio.model.causal`, evaluates strictly in memory via `compileCausalModel` + `evaluateCausalCompiled`, and displays the before→after primary headline metric delta with zero disk writes (`R-037`).
4. **Specimen order and catalog extensibility**:
   - Keep `EXPLORATORY_DEMO_IDS = ['bp-hardtech-mfg', 'bp-ai-saas-launch', 'bp-chain-expansion']` (leading with the most striking "100% yield still unachievable" proof), and append any additional validated specimens returned by `/bizsim/specimens` automatically using their catalog title/question metadata.
   - Update `DEFAULT_SPECIMEN_ID` in `specimen-store.ts` to `'bp-hardtech-mfg'` (or keep consistent with `EXPLORATORY_DEMO_IDS[0]`).
5. **100% `--dsw-*` + `color-mix()` styling (`R-042`)**:
   - Left iron-rule column uses high-contrast surface tokens (`var(--dsw-alias-bg-module-platform)` with subtle `color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, var(--dsw-alias-bg-module-platform))` accent and semantic border), keeping WCAG AA legibility in both light and dark modes without hardcoding `#0f172a` or any `#hex`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `guide.open()` + specimen `ready` | unchanged (excluded from `Cases`) | unchanged | Gate 2 mounts root `WhatIfCausalLab` via `STUDIO_LAB_HOST_FACTORY`; Gate 5 optional full read-only dossier | unchanged | untouched (`GuidePage` never mutates draft/attachments) |
| `guide.preview(id)` + specimen `ready` | unchanged | unchanged | lands directly on Gate 2 live `WhatIfCausalLab` | unchanged | untouched |
| specimen `loading` | unchanged | unchanged | artifact column shows localized loading status; 5-gate rail & iron-rule panel stay interactive | unchanged | untouched |
| specimen `error` / offline | unchanged | unchanged | honest `guide.specimenFallback` notice + static 5-gate walkthrough with zero `<input>` sliders | unchanged | untouched |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `layout.selectPanel` / `layout.panelInfo` | `@deepseek-ai/dsh-client-ui-layout` via `ctx.get('layout')` | Switches to/from `GUIDE_ID` without touching sessions or composer |
| `ctx.slots.registerFactory` / `renderFactorySlot` | `@deepseek-ai/dsh-client-ui-slots` root `STUDIO_LAB_HOST_FACTORY` | Renders keyed `bizsim.studio.lab` (`what-if`) cleanly with zero `SessionProvider` |
| `DshButton` / `--dsw-*` CSS tokens | `@deepseek-ai/dsh-client-ui-primitives` | Supports light/dark themes and keyboard focus rings natively |

- [ ] Failure & degraded error paths (404 / 500 / malformed specimen / unavailable `layout`) verified without unhandled rejection and with zero `<input>` sliders in fallback
- [ ] Rapid specimen switching guarded by existing `useSpecimen` generation counter & `AbortController`
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard `ArrowLeft`/`ArrowRight` gate switching & `Escape` focus retention verified

## Alternatives

1. **Keep old 6-section GuidePage and add a "Start" CTA** — Rejected: fails to eliminate multi-numbered competing sections, misleading static SVG controls, and two-step demo selection.
2. **Interactive mini-sandbox only (Option A) or long editorial essay (Option B) or goal-picker only (Option C)** — Rejected by Owner during v3 review: all three hid BizSim's 5-gate governed process (freeze basis → deterministic What-If → isolated red-team pre-mortem → unaveraged multi-seat panel → traceable human brief), failing to establish deep institutional trust.
3. **Hardcode 3 case views in `GuidePage`** — Rejected: breaks extensibility whenever a new specimen is added and violates single-source projection truth (`R-037`).
- Promote to openspec/rejected/: no (existing R-037, R-038, and R-042 already cover the durable guardrails; this is a UX evolution within cockpit/workspace-ui)

## Risks / Trade-offs

- **Risk**: `GuidePage` previously deferred fetching specimen JSON until `result === true` (`guide.preview()`), whereas the new 5-gate anatomy fetches the active specimen as soon as `GuidePage` opens so Gate 1 shows the real basis table immediately.
  - **Mitigation**: `useSpecimen` is strictly read-only (`GET /bizsim/projection?specimen=...` + `detail=studio`, zero session/case side effects), uses `AbortController` + generation guards, and unit/offline tests that mock 404 still fall back cleanly to static zero-`<input>` mode without console errors.
- **Risk**: Existing contract tests (`cockpit-client.spec.ts`, `dsh-whole-client-assembly.vitest.ts`) assert old selectors (`[data-guide-causal-diagram="true"]`, `[data-guide-tips="true"]`, `button[data-guide-open-specimen]`).
  - **Mitigation**: Update the spec and both test suites in the same change to assert the new 5-gate contract (`data-guide-pipeline="true"`, `data-guide-gate="1..5"`, `data-guide-specimen`, Gate 2 `WhatIfCausalLab`, Gate 3 live red-team stress, Gate 5 provenance trace, and static zero-`<input>` fallback).

## Migration Plan

none (pure client UI update on `GuidePage`; no run schema, state, or profile migration).
