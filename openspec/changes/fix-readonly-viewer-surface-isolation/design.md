# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-596 | Opening a non-legacy finished historical case from `Cases` (blank readonly viewer) | `CaseProgressDock` rendered stale `决策工作台` button opening `section: 'decision'`, squeezing wide `DecisionView` into narrow right sidebar | `tests/contracts/dsh-whole-client.vitest.ts :: readonly case viewer dock opens brief instead of sidebar studio and avoids stale 决策工作台 copy` |
| BUG-597 | Opening a malformed or slow-loading case from `Cases` (blank readonly viewer while `/bizsim/projection` is loading or errored) | `QuickstartDock` (and sibling `HeroOptionsEntry`/`ImportFolderEntry`) mounted over the read-only locked composer | `tests/contracts/dsh-whole-client.vitest.ts :: QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored` |

## Context

- Plane: deterministic software plane (browser client UI surfaces and ViewModel)
- Checked rejected: `R-037` (strict read-only cockpit, zero case writes), `R-038` (keep DSH native composer intact), `R-042` (bilingual dictionaries, no literal copy), `R-043` (`rolldown` client bundle), `R-046` (browser-free 66-plugin runtime tests in `pnpm test`).

## Goals / Non-Goals

- Goal: Delete the duplicated ad-hoc `hasBoundRun` checks across `QuickstartDock`, `HeroOptionsEntry`, and `ImportFolderEntry` in favor of a single `canShowBlankIntake` backed by `view-model.mjs::deriveSessionMode` + `viewer-lock.mjs::isViewSession`/`subscribeViewSessions`; remove the narrow-sidebar `DecisionView` embed branch and stale `决策工作台` copy from readonly viewers.
- Non-Goal: Modifying `vendor/dsh`, changing live-case main-canvas `DecisionView`, or suppressing `QuickstartDock` on genuinely unbound `blank_intake` sessions that carry a generic model `composerBlock`.

## Decisions

- **BUG-596 (`ambient.mjs`, `cockpit-hub.mjs`, `dictionaries-{zh,en}-intake.mjs`)**:
  - `CaseProgressDock` readonly branch routes directly to `openCockpitTab(props.sidebarRight, 'brief', props.sessionId)` with `tr(t, 'ambient.openBrief')` whenever `!vm.canResumeInChat`.
  - `CockpitHub` restricts `HUB_SECTIONS` to `['brief', 'process', 'settings']`, deletes its `DecisionView` import/embed branch, and maps any legacy `'decision'` navigation back to `'brief'`.
  - `ambient.openStudio` aligns with `view.decision` (`决策台` / `Decision Desk`).
- **BUG-597 (`viewer-lock.mjs`, `view-model.mjs`, `intake-actions.mjs`, `quickstart.mjs`)**:
  - Deleted 3 duplicated `hasBoundRun` copies across `QuickstartDock`, `HeroOptionsEntry`, and `ImportFolderEntry`; centralized into `canShowBlankIntake(opts)` in `intake-actions.mjs` backed by `deriveSessionMode` + `sessionCapabilities(mode).showIntakeStrip`.
  - `viewer-lock.mjs` exports `isViewSession(sid)` and `subscribeViewSessions(fn)` (notified on `markViewSession`, `syncRetiredSessions`, `resetLandedSessionIfNeeded`, and `onStoreReset`) so mounted intake components immediately unmount when a blank session becomes a readonly viewer.
  - `deriveSessionMode` treats any `projection && projection.run` as a bound run even if `projection.error` is set, and `canShowBlankIntake` also checks `useProjection('workingDirectory')` plus the readonly viewer lock reason (`tr(t, 'viewer.composerBlocked')`) while leaving generic host blocks (`{ kind: 'model', reason: 'Select model first' }`) untouched on clean `blank_intake` sessions.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` (unbound Lead) | unchanged | no-case | unchanged | no-case | Unlocked (or generic model block degrades demo); `QuickstartDock` + `HeroOptionsEntry` mount |
| `readonly_viewer` (ready / loading / errored) | unchanged | `Brief` in `brief \| process` sidebar (`decision` -> `brief`) | Never embedded in narrow sidebar | `Process` in sidebar | Locked read-only; `CaseProgressDock` opens `brief`; `QuickstartDock`/`HeroOptionsEntry`/`ImportFolderEntry` hidden |
| `live_case` (active non-blank) | unchanged | `Brief` in sidebar | Full wide `DecisionView` in main-canvas `conversation.view` | `Process` in sidebar | Unlocked; intake strip hidden |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-conversation` + `@deepseek-ai/dsh-client-ui-sidebar-right` | `SessionInputShell`, `conversation.input.dock`, `conversation.hero.options`, `conversation.input.left`, `sidebar.right.pane.tab`, `useProjection('workingDirectory')` | Readonly viewer sessions keep `blank: true` while `workingDirectory` points to `<ws>/runs/<case>` and `conversation.blocks` locks the composer |

- [x] Failure & degraded error paths (500 projection error, loading/pending projection, malformed brief) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (reactive `subscribeViewSessions` eliminates mount-before-`markViewSession` race)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (removing wide `DecisionView` from narrow sidebar and removing overlapping intake strip fixes narrow overflow/crowding)
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Keeping `DecisionView` embedded inside `CockpitHub` for blank readonly viewers with a custom narrow layout: violates `openspec/specs/cockpit/ui/spec.md` (`Unified right-sidebar tab` and `Blank historical case viewer`) and leaves `WhatIfLab` write-intent controls pointed at a locked composer.
- Hiding `QuickstartDock` on ANY truthy `composerBlock`: would break UX v7's contract that clean `blank_intake` sessions with a generic model `composerBlock` still show the 3 concierge cards and degrade demo submission to draft-only.
- Promote to openspec/rejected/: no (existing `openspec/specs/cockpit/ui/spec.md` requirements and `R-037`/`R-038`/`R-042` already own the durable boundaries)

## Risks / Trade-offs

- Historical readonly viewers rely on right-sidebar `Brief` + `Process` + full `FINAL.md` preview rather than interactive `WhatIfLab` sliders; active live sessions keep full main-canvas `Decision Desk`.

## Migration Plan

none
