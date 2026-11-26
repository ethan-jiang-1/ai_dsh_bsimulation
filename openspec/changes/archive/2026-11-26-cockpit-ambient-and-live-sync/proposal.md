# Proposal: cockpit-ambient-and-live-sync

## Why

With unified right-sidebar `BizSim` tabs and left-sidebar `Cases` landed, DSH sessions still begin with the right sidebar collapsed and show no ambient case progress inside the active conversation header, composer dock, chat turn tail, or left session list rows—while projection refresh relies solely on fixed 2-second polling rather than host file-change and connection-reset events.

## 可观察断言

- 入口: Any bound BizSim conversation (`conversation.session.header.utilities`, `conversation.input.dock`, `sidebar.session.row.leading/.hover`, `conversation.chat.turnTail`, `/bizsim`, `/pace`, keyboard shortcut, and Composer split quick-pace trigger) alongside non-BizSim ordinary sessions.
- 看到: Bound BizSim conversations display read-only ambient status, compact 8-phase progress dock, latest-turn deliverable card, slash commands, shortcut, quick-pace menu, and one-shot `sidebarRight.mounted` expand; ordinary non-BizSim sessions stay silent (`return null`); `workspaceFiles.changes` and `connection/reset` invalidate projections immediately via optional `ctx.inject`.
- 反例: Removing the non-BizSim `return null` / `no-case` guard in the ambient header chip causes non-BizSim sessions to render chrome and fails `tests/contracts/cockpit-client.spec.mjs`.

## What Changes

- Register five additive `list`-slot ambient perception components (`conversation.session.header.utilities`, `conversation.input.dock`, `sidebar.session.row.leading`, `sidebar.session.row.hover`, `conversation.chat.turnTail`) that stay read-only and return `null` on non-BizSim / unbound sessions.
- Mount optional host capabilities strictly via guarded runtime `ctx.inject`: `/bizsim` & `/pace` commands (`commandUi`), `bizsim.cockpit.open` shortcut (`shortcuts`), `workspaceFiles.changes` + `connection/reset` projection invalidation (`remote`), plus Composer quick-pace menu and strict one-shot `ctx.sidebarRight.mounted` auto-open per bound session.
- Add optional read-only `dsh-resource://subagentchat/session/...` jump link in Process when subagent chat metadata exists, keeping top-level `export const inject` minimal so restricted hosts activate without errors.
- 明确不做：不修改 `vendor/dsh`；不替换 `conversation.chat.row` / `conversation.composer` / `conversation.view.content`；不绕过 `bsim` 直接写 run 文件或回答 HITL；不对非 BizSim 会话自动展开右侧栏。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Add read-only ambient conversation perception slots with non-BizSim silence, native `/bizsim`/`/pace` commands + shortcut + quick-pace menu + one-shot auto-open, and optional `ctx.inject` event-driven projection invalidation + minimal-host resilience.

## Impact

- Owner files: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `tools/build/client.mjs`, `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`
- Compatibility: Top-level `export const inject` remains unchanged (`['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces']`); hosts omitting `commandUi`, `shortcuts`, `remote`, or `resources` degrade cleanly.
- Acceptance: `pnpm build:client`, `pnpm typecheck`, `pnpm openspec:check`, `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm test:mutants`, `pnpm verify`, isolated `dom-replay` & `dsh-page` light/dark sighting, independent review, and issue `--close` with itemized `AC1..AC8`.

## Decomposition

- source_issue: `2026-11-26-cockpit-native-ux-elevation`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Final vertical slice under N <= 3 and D49 (<= 4 A+M reqs): 1) visual foundation (archived), 2) IA consolidation (archived), 3) ambient conversation slots, native commands/shortcut/quick-pace, one-shot auto-open, and optional `ctx.inject` event sync.
- not_split_because: All ambient slots, optional runtime `ctx.inject` mounts, passive session-row cache, and one-shot auto-open share one client enhancement boundary and close AC5–AC8 atomically.
- landing_order: `cockpit-native-visual-foundation` (1/3) -> `cockpit-native-ia-and-cases-hub` (2/3) -> `cockpit-ambient-and-live-sync` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/store.mjs`
- seam: ui
- bounded question: Can BizSim surface continuous read-only case awareness inside conversation slots, commands, and event-driven refreshes while staying completely silent on non-BizSim sessions and resilient on minimal hosts?
- adjacent contracts: `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`
- evidence seam: `cockpit`
- not in scope: Modifying `vendor/dsh`, writing state files from UI, adding HITL decision forms, adding runtime npm dependencies
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `_backlog/issues/2026-11-26-cockpit-native-ux-elevation.md`
- discovery entry: `_backlog/issues/2026-11-26-cockpit-native-ux-elevation.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
