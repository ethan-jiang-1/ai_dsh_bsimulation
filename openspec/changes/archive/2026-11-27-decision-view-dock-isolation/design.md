# Design: decision-view-dock-isolation

## Context

In DSH's conversation layout, `conversation.input.dock` (`CaseProgressDock`) sits at the bottom of the conversation frame even when `conversation.view` (`DecisionView`) renders a full-page decision view. Because `.bsim-dock` previously used the translucent `--dsw-elevation-panel` token and `CaseProgressDock` remained visible during `DecisionView`, underlying text in `.bsim-view` bled through `.bsim-dock`.

## Goals / Non-Goals

- Goals:
  - Suppress `CaseProgressDock` cleanly whenever a `DecisionView` instance is mounted (`retainDecisionView` / `useDecisionViewActive`).
  - Provide defense-in-depth CSS `:has(.bsim-view) .bsim-dock { display: none; }` and opaque `.bsim-dock` surface background `var(--dsw-alias-bg-module-platform)`.
  - Give `.bsim-view` extra bottom padding (`padding: 16px 16px 36px;`).
- Non-Goals:
  - Do not hide `CaseProgressDock` in normal chat turns or modify `vendor/dsh`.

## Decisions

- Maintain a tiny ref-counted `decisionViewCount` and listener list in `store.mjs` (`retainDecisionView`, `useDecisionViewActive`, reset in `resetStore`) so mounting/unmounting `DecisionView` cleanly suppresses and restores `CaseProgressDock` without touching `ambient.mjs` module coupling.
- Switch `.bsim-dock` background in `shell.mjs` to solid `var(--dsw-alias-bg-module-platform)` while retaining `--dsw-elevation-panel` on floating popovers/menus (`.bsim-header-popover`, `.bsim-pace-menu`).

## Alternatives

- Relying solely on CSS `:has(.bsim-view)`: rejected as sole mechanism because host DOM wrappers between `conversation.view` and `conversation.input.dock` may vary across pane layouts, whereas explicit React coordination works across all host DOM structures.

## Risks / Trade-offs

- Ref-counting (`decisionViewCount`) supports multiple split panes cleanly: `CaseProgressDock` stays suppressed while count > 0 and restores immediately when cleanup brings count back to 0.

## Migration Plan

- Update `store.mjs`, `surfaces/brief.mjs`, `surfaces/ambient.mjs`, `shell.mjs`, rebuild `client.js`, run all client/surface contracts.
