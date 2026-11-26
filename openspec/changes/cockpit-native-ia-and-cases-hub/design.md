# Design: cockpit-native-ia-and-cases-hub (2/3)

## Context

In `vendor/dsh`, `ui-sidebar-right` hides card descriptions on the Start page once total registered `sidebarRightTabs` exceed `MAX_DESCRIBED_ENTRIES = 4`. BizSim's four separate right tabs (`bizsim-cockpit`, `bizsim-cases`, `bizsim-process`, `bizsim-settings`) pushed the total past 4 and forced `Cases` (a cross-workspace portfolio list) into a 360px right pane. Meanwhile, `ui-schedule` proves DSH's first-class pattern for portfolio management: `sidebar.panellist` icon + full-width `main` Master-Detail canvas (`TaskManagerPage`), plus `SegmentedTabs` for sibling views inside a pane.

## Goals / Non-Goals

- **Goals**:
  1. Register one unified right-sidebar tab `bizsim-cockpit` (`BizSim`) with `DshSegmentedTabs` (`brief` | `process` | `settings`) and `navigation.params.section` deep-linking.
  2. Redirect Composer `SettingsEntry` (`onOpen`) to `ctx.sidebarRight.openTab('bizsim-cockpit', { params: { section: 'settings' } })`.
  3. Promote `Cases` to left-sidebar `sidebar.panellist` (`id: 'bizsim-cases'`, `order: 20`, icon `BizSimMark`) and full-width `main` (`key: 'bizsim-cases'`) Master-Detail page (`filters`, `DshInput` search, workspace-grouped list, right-pane live read-only Brief preview, Open/View actions, and "New simulation" via optional `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`).
- **Non-Goals**: No edits to `vendor/dsh`, no replacement of `sidebar.right.tab.guide`, no change to `routes.mjs` or `bsim` write boundaries, no Change 3/3 ambient conversation slots yet.

## Decisions

1. **Unified right tab + preserved pure section helpers (`surfaces/cockpit-hub.mjs`)**: Keep `BriefTab`, `ProcessTab`, `SettingsTab` exported as compatible section helpers and mount `CockpitHub` in `bizsim-cockpit` using `CockpitShell` + `DshSegmentedTabs`. Deep-link props (`navigation.params.section` or `props.section` / `props.params?.section`) synchronize active section cleanly via `useEffect` on navigation param changes without overriding user tab clicks on unchanged navigation params.
2. **Optional `uiWorkspace.startSession` access via `ctx.get('uiWorkspace')`**: Top-level `export const inject` remains minimal (`['effect', 'sessions', 'workspaces', 'sidebarRightTabs', 'sidebarRight', 'slots', 'locale']`) so minimal hosts activate cleanly; `registration.mjs` resolves `ctx.get?.('uiWorkspace')` dynamically (`startSession?.(undefined, { agentPreset: 'lead' })`, falling back to `openSession` / `createNewCase`).
3. **Read-only Master-Detail right pane**: Selecting a row in `CasesMainPage` sets local `selectedPath` and renders a right-hand detail card displaying case summary, workspace binding state, live read-only `BriefDocument`/`briefNotReady` preview (via `useProjection` on selected run path / linked session), and Open/View/Dismiss buttons (`Escape` closes detail pane like `TaskManagerPage`). Zero state writes from the client.

## Alternatives

- *Replace `sidebar.right.tab.guide` to force descriptions past 4 entries*: Rejected (`replaceRisk: high`; breaks future host Start-page features and violates Issue decision #2).
- *Require `'uiWorkspace'` in top-level `export const inject`*: Rejected because minimal hosts without `uiWorkspace` would fail to activate BizSim at boot.

## Risks / Trade-offs

- Existing contract assertions in `cockpit-shell.spec.mjs` (`CockpitShell` use count), `readme-facts.spec.mjs` (`four right-sidebar tab types`), `cockpit-client.spec.mjs` (4-tab registration assertions), and `docs/design/40-cockpit.md` bind directly to the pre-consolidation 4-tab topology and must be updated atomically in this change.

## Migration Plan

Land within single client bundle build + contract update + `pnpm export-dist`. Reversible in one revert if needed.
