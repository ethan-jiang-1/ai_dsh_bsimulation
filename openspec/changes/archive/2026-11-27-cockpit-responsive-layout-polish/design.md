# Design: cockpit-responsive-layout-polish

## Context

`SURFACE_CSS` left several containers vulnerable at constrained widths (`1280px` split columns, `390px` mobile viewports, and narrow right panes beside document split preview): buttons wrapped vertically, `.bsim-search-row` did not force 100% child width, `.bsim-footer` used `position: sticky` with `--dsw-alias-bg-base` over contrasting card surfaces, header/tab controls collided, and `@media (max-width: 820px)` locked `.bsim-cases-page` to `overflow: hidden`.

## Goals / Non-Goals

- Goals:
  - Prevent `.bsim-button` character wrapping (`white-space: nowrap; flex-shrink: 0`) and let `.bsim-cases-detail-head` wrap cleanly if needed.
  - Ensure `.bsim-search-row` expands `DshInput` / `<input>` to 100% width.
  - Make `.bsim-footer` normal document flow with transparent background so it blends with every surface and never clips mid-content.
  - Keep `.bsim-header-id` / `.bsim-header-level` / `.bsim-seg-tabs` collision-free in narrow panes.
  - Ensure `@media (max-width: 820px)` `.bsim-cases-page` scrolls cleanly without horizontal overflow.
- Non-Goals:
  - Do not change `SHELL` inline layout invariants tested by `cockpit-shell.spec.mjs`.

## Decisions

- Keep all color rules strictly DSH CSS alias variables (zero hex literals) and retain `--dsw-elevation-panel` on popovers/menus so all stylesheet gates remain green.
- Use inline flex-shrink / `minWidth: 0` hints in `CaseDetailPane` (`surfaces/cases.mjs`) alongside `.bsim-cases-detail-head { flex-wrap: wrap; }`.

## Alternatives

- Shortening copy labels instead of fixing CSS layout: rejected because localization spans both `zh` and `en` strings of varying widths across arbitrary viewport sizes.

## Risks / Trade-offs

- Normal-flow `.bsim-footer` requires scrolling to the bottom of a brief/process document instead of floating pinned at the fold, which eliminates all mid-paragraph clipping and mismatched background strips.

## Migration Plan

- Update `shell.mjs` + `cases.mjs`, rebuild `client.js`, verify `cockpit-surface`, `cockpit-shell`, `cockpit-client`, `cockpit-cases-client`, and `client-modules`.
