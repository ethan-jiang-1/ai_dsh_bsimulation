# Design

## Context

- Domain owners: `packages/bizsim-pack/src/host/{workspace,session-link}.mjs` (deterministic host plane) and `packages/bizsim-pack/src/client/**` (deterministic browser UI plane).
- Checked rejected: R-001, R-037, R-042, R-046, R-059

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-630` | `enterSession(..., { mode: 'view' })` + `working-directory/change` / blank `session/created` | Logs `session.link.pending`/`refused` and risks hijacking unlinked `state.json` | `tests/lib/host/host-session-link.spec.mjs :: view-mode enterSession never links unlinked state.json or logs session.link.pending, and startup blank session/created skips spurious session.link.refused` |
| `BUG-631` | Dormant session lookup when events lack `working-directory/change` | `findPersistedBinding` ignores `projections.values.workingDirectory` | `tests/lib/host/host-workspace.spec.mjs :: resolveSessionRun reads DSH 0.2.2 SessionObservation.projections.values.workingDirectory when events omit working-directory/change` |
| `BUG-632` | `openCase` after `sessions.create` when `enter` fails or is superseded | Orphan blank session stays unarchived | `tests/contracts/dsh-whole-client.vitest.ts :: openCase archives newly created blank session when enter fails or a newer openCase supersedes it` |
| `BUG-633` | `Cases` in `<= 820px` detail mode when `openCase` rejects | `opening.error` hidden inside `display: none` master pane | `tests/contracts/dsh-whole-client.vitest.ts :: Cases mobile detail pane surfaces openError visibly at 390px when master is hidden` |
| `BUG-634` | Corrupt `state.json` or `decisions/DECISIONS.md` row selected in `Cases` | Grouped under `active`; preview fires HTTP 400 projection losing artifact attribution | `tests/contracts/dsh-whole-client.vitest.ts :: Cases isolates unreadable cases from Active and CaseDetailPane attributes failing artifact without firing HTTP 400 projection` |
| `BUG-635` | Registered empty custom workspace with 0 cases in `Cases` | Competing primary CTAs, CTA routes to default workspace, shows `cases.notRun` | `tests/contracts/dsh-whole-client.vitest.ts :: Cases empty state shows single primary CTA honoring registered custom workspace and hides workspace-not-a-case jargon` |
| `BUG-636` | Click document link inside `Cases` `CaseDetailPane` | Invokes unmounted `sidebarRight.openResource`, logging warning | `tests/contracts/dsh-whole-client.vitest.ts :: CaseDetailPane document links route via openWithDoc without calling unmounted sidebarRight.openResource` |
| `BUG-637` | `CaseDocActions` compact mode at `390×820` opens menu or copies `FINAL.md` | Menu clips off right edge; inline `role="status"` widens `PreviewFrame` header | `tests/contracts/dsh-whole-client.vitest.ts :: CaseDocActions compact status feedback floats without widening nowrap header and clamps menu inside narrow viewport` |
| `BUG-638` | Select `custom` in `SettingsTab` and unmount without blurring | Cache keeps empty `custom` draft with sticky error and blocks cross-tab sync | `tests/contracts/dsh-whole-client.vitest.ts :: SettingsTab reverts abandoned empty custom draft on unmount and restores cross-tab sync` |
| `BUG-639` | Render `WhatIfLab` driver slider with `BasisRefChip` | Interactive `<button>` nested inside `<label>` | `tests/contracts/cockpit-surface-parity.spec.mjs :: Decision Desk WhatIfLab never nests interactive BasisRefChip buttons inside slider label elements` |
| `BUG-640` | Open historical case in read-only blank viewer | Shows new-simulation `hero.subtitle` and desktop-only `ambient.readonlyHint` | `tests/contracts/dsh-whole-client.vitest.ts :: Readonly historical viewer hides new-simulation hero subtitle and uses device-neutral readonlyHint copy` |
| `BUG-641` | Open `DecisionView` in session A while viewing chat in session B | Global `decisionViewCount` hides session B's `CaseProgressDock` | `tests/contracts/dsh-whole-client.vitest.ts :: retainDecisionView scopes Decision view suppression per session so CaseProgressDock stays visible in other sessions` |

## Goals / Non-Goals

- **Goals**: Fix all 12 P0/P1 defects cleanly inside `packages/bizsim-pack`, prove every fix red→green with `pnpm backlog:prove-red`, re-verify live on DSH `0.2.2-rc.5` CDP, and keep all bilingual, bundle, coverage, and mutant gates green.
- **Non-Goals**: Modifying `vendor/dsh/` (`R-001`), adding write paths from cockpit UI (`R-037`), changing `groupCases` healthy semantics or `joinCases` mixed-workspace counts, or relaxing any test/gate baselines.

## Decisions

1. **Per-Context host view-session tracking + blank startup exemption (`BUG-630`)**: Track `mode: 'view'` sessions per host `ctx` via `WeakMap` (`markHostViewSession`, `clearHostViewSession`, `isHostViewSession`) in `workspace.mjs`, cleared on bind/reset/retire; skip `installSessionLink` for host view sessions and un-entered blank startup sessions (`!remember && !caseDir`).
2. **DSH `0.2.2` projection path + `openCase` cleanup (`BUG-631`, `BUG-632`)**: Read `observed?.projections?.values?.workingDirectory` before legacy `projectionValues` in `findPersistedBinding`; archive newly created blank sessions on `/bizsim/session/enter` failure or supersede in `openCase`.
3. **Cases Hub integrity (`BUG-633`–`BUG-636`)**: Render `.bsim-cases-detail-error[role="alert"]` inside `CaseDetailPane` hidden above `821px`; isolate `row.error` into `unreadable` bucket and short-circuit `CaseDetailPane` `useProjection(null)` with attributed artifact hint via shared `unreadableRowHint`; suppress duplicate `headBar` primary CTA and `cases.notRun` on clean empty custom workspaces while preserving `joinCases` semantics; prioritize `openWithDoc` when provided from `Cases`.
4. **Compact popover geometry, settings cleanup, a11y, readonly hero, session-scoped dock (`BUG-637`–`BUG-641`)**: Keep existing `.bsim-doc-actions-bar`/`.bsim-doc-actions-menu` rules while floating `.bsim-doc-actions-status` in compact mode and dynamically clamping right offsets inside viewport/clipping ancestors; revert pending empty custom drafts on `SettingsTab` unmount (`revertPendingCustomDrafts`); convert `WhatIfLab` slider container to `div` with `<label htmlFor>` + sibling `BasisRefChip`; suppress `hero.subtitle` when an active blank session is a readonly viewer and neutralize `ambient.readonlyHint`; key `retainDecisionView(sessionId)` / `useDecisionViewActive(sessionId)` per `sessionId`.

## Alternatives

- Splitting into 4 separate OpenSpec Changes was rejected per user direction because all 12 fixes conform to existing `cockpit/ui` and `cockpit/projection` specs and rebuild one shared `client/client.js` bundle.
- Promote to openspec/rejected/: no (all 12 fixes restore existing spec contracts rather than retiring a design route)

## Risks / Trade-offs

- **Reverse-patch isolation on shared files (`surfaces/cases.mjs`)**: Mitigated by keeping each bug's edits (`CaseDetailPane` error, unreadable attribution, empty state CTA, `openWithDoc` routing) spatially distinct so each card's `git diff -R` applies cleanly to `HEAD` during `pnpm backlog:prove-red`.
- **Complexity budget (`max: 40`)**: Mitigated by extracting small helpers (`unreadableRowHint`, `computeCompactRightOffset`, `revertPendingCustomDrafts`, `isActiveReadonlyHeroViewer`, `decisionViewKey`).
