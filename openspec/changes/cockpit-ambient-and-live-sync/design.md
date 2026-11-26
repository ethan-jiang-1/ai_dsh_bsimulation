# Design: cockpit-ambient-and-live-sync (3/3)

## Context

Changes 1/3 and 2/3 established DSH-native primitives/tokens, document preview splitting, brand mark parity, unified right-sidebar `BizSim` (`SegmentedTabs`), and left-sidebar full-width `Cases`. This final change connects BizSim passively into the live conversation flow (`conversation.session.header.utilities`, `conversation.input.dock`, `sidebar.session.row.leading`, `sidebar.session.row.hover`, `conversation.chat.turnTail`), adds native `/bizsim` & `/pace` slash commands, keyboard shortcuts, a Composer quick-pace popover, restrained one-shot right-sidebar auto-open, and workspace event invalidation—without sacrificing non-BizSim silence or minimal-host boot compatibility.

## Goals / Non-Goals

- **Goals**:
  1. Render read-only ambient indicators strictly for bound BizSim sessions; return `null` immediately for ordinary non-BizSim sessions or `no-case` snapshots.
  2. Keep sidebar session rows (`sidebar.session.row.leading/.hover`) purely cache-driven (`getCachedProjection`) with zero per-row timers/fetches.
  3. Mount `commandUi`, `shortcuts`, `remote` (`workspaceFiles.changes` + `connection/reset`), and `resources` exclusively via optional runtime `ctx.inject([...], ...)` guards so top-level `export const inject` never breaks minimal hosts.
  4. Enforce strict one-shot auto-open per bound session via `ctx.sidebarRight.mounted` on first readable brief or pending H1/H2, never reopening after manual collapse.
- **Non-Goals**: No edits to `vendor/dsh`, no `replace` on host conversation slots (`conversation.chat.row`, `conversation.composer`, `conversation.view.content`), no direct state writes or HITL answers.

## Decisions

1. **Ambient module + Enhancement module split**: Place pure React ambient components (`SessionHeaderChip`, `CaseProgressDock`, `SessionRowMark`, `SessionRowHover`, `DeliverableTurnCard`) + `useOneShotAutoOpen` inside `surfaces/ambient.mjs` and Cordis optional-service bindings (`/bizsim`, `/pace`, shortcut, `workspaceFiles.changes`, `connection/reset`) inside `enhancements.mjs`, keeping every file well below the 400-line ceiling.
2. **Composer quick-pace split trigger**: Preserve existing primary `SettingsEntry` click semantics (`props.open()` -> `bizsim-cockpit` section `settings`) while adding a compact adjacent trigger button (`bsim-pace-toggle`) that toggles a read/write pace popover (`auto`, `fast`, `medium`, `slow`) through the shared `saveSettingsDraft` route.
3. **One-shot auto-open lattice**: Keyed by `sessionId` inside module-level `autoOpenedSessions` `Set` (reset cleanly in `resetStore()`). Opens `bizsim-cockpit` once only when `sidebarRight.mounted` snapshot matches `sessionId` (or reactive subscriber fires for `sessionId`), projection has readable brief or pending H1/H2 (`ready` / `ready_with_gaps` / `ask.hitl.type`), and `sessionId` has not yet auto-opened.
4. **No silent swallows**: Any optional host service guard uses explicit capability checks and logs `console.warn` on unexpected runtime exceptions so AST `document-only` rules remain green.

## Alternatives

- *Declare `commandUi`, `shortcuts`, `remote`, `resources` in top-level `export const inject`*: Rejected because minimal test/profile hosts lacking any optional service fail to activate BizSim at all.
- *Poll `/bizsim/projection` inside every `sidebar.session.row.*` row*: Rejected as O(N) network amplification; rows read passive cache populated by `store.mjs` instead.

## Risks / Trade-offs

- Passive cache in sidebar rows displays indicators only once a BizSim session or `/bizsim/cases` load has populated the store; this trades proactive background queries for zero overhead on non-BizSim users.

## Migration Plan

Additive and bounded; uninstalling or reverting returns cleanly to Change 2/3 IA without touching run files on disk.
