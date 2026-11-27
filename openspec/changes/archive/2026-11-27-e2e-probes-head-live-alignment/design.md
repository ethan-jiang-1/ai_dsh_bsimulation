# Design

## Context

Unified IA + `useOneShotAutoOpen` on `CaseProgressDock` caused DSH to open both `Start` (`开始`) and `BizSim` in `[data-sidebar-right-tab]`, hiding `button[data-dockkit-add-tab]`. Meanwhile `Cases` renders `<section class="bsim-cases-page">` without `[data-bizsim-shell="cases"]`, and top-left brand chrome also contains the exact string `BizSim`.

## Goals / Non-Goals

- **Goal**: Make `page-replay.mjs`, `journey.mjs`, and `cockpit-shot.mjs` work deterministically whether `BizSim`/`Start` is auto-opened or opened via `data-dockkit-add-tab`, scope `BizSim` tab/guide queries to right-sidebar selectors (`[data-sidebar-right-tab]`) / right-pane bounds (`left > window.innerWidth * 0.35`), and match `.bsim-cases-page`.
- **Non-Goal**: Change product DOM attributes or DSH host behavior.

## Decisions

1. **Support both auto-opened right tabs and `data-dockkit-add-tab` in `page-replay.mjs` and `journey.mjs`**: Prefer `[data-sidebar-right-tab]` when `BizSim` is already mounted; fall back to `Start`/`开始` tab or `button[data-dockkit-add-tab]` + right-pane guide click.
2. **Scope `BizSim` clicks in `journey.mjs` and `cockpit-shot.mjs`**: Check `[data-sidebar-right-tab]` and right-side viewport coordinates (`rect.left > window.innerWidth * 0.35`) instead of scanning all document nodes for `'BizSim'`, avoiding false hits on the left sidebar brand mark/name and honoring `probes-ia.test.mjs` (`'BizSim Cockpit'` forbidden in `cockpit-shot.mjs`).
3. **Query `[data-bizsim-shell="cases"], .bsim-cases-page` in `journey.mjs` `shellText('cases')`**: Matches live `<section class="bsim-cases-page">` directly without falling back to `document.body`.

## Alternatives

- Re-adding `[data-bizsim-shell="cases"]` to `cases.mjs` was rejected to keep `BUG-300` strictly probe-only (`--no-spec`) and avoid modifying shipped product code unnecessarily.

## Risks / Trade-offs

- Right-pane coordinate filtering (`left > window.innerWidth * 0.35`) assumes standard split layout (`1280px`+ desktop probes); `[data-sidebar-right-tab]` takes precedence regardless of viewport width.

## Migration Plan

None; E2E probe scripts only.
