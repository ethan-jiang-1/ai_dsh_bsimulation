# Design: narrow-cockpit-segmented-tabs-and-header

## Context

`DshSegmentedTabs` renders `PRIMITIVES.SegmentedTabs` inside `.bsim-segmented` when running on a full DSH host, and falls back to `.bsim-seg-tabs` / `.bsim-seg-tab` otherwise. Previously `SURFACE_CSS` styled only `.bsim-seg-tabs` / `.bsim-seg-tab`, leaving host `[role="tablist"]` / `[role="tab"]` nodes unconstrained when the right sidebar narrows. At the same time, `.bsim-header-title` had `min-width: 0; overflow: hidden; text-overflow: ellipsis`, causing `.bsim-header-id` in narrow `SurfaceHeader` strips to shrink short localized titles (`过程`) into `过..` instead of shrinking `.bsim-header-level`.

## Goals / Non-Goals

- Keep segmented tabs on a single scrollable row (`flex-wrap: nowrap; overflow-x: auto;`) for both host `PRIMITIVES.SegmentedTabs` (`[role="tablist"]` / `[role="tab"]`) and fallback `.bsim-seg-tabs`.
- Keep `.bsim-header-id > svg` and `.bsim-header-title` unshrunk (`flex-shrink: 0`) so short headings stay intact, delegating ellipsis shrinkage to `.bsim-header-level`.
- Non-Goal: altering `SHELL.header` (`38px`) dimensions, adding hex colors, or modifying `vendor/dsh`.

## Decisions

- Target `.bsim-segmented [role="tablist"]` and `.bsim-segmented [role="tab"]` inside `SURFACE_CSS` without changing host primitive markup.
- Remove `min-width: 0; overflow: hidden; text-overflow: ellipsis;` from `.bsim-header-title` and apply `flex-shrink: 0;` on `.bsim-header-id > svg` and `.bsim-header-title`, keeping `.bsim-header-level` as `flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis;`.

## Alternatives

- Wrapping `PRIMITIVES.SegmentedTabs` in inline `style` overrides inside `dsh-primitives.mjs`: rejected because descendant `[role="tab"]` elements cannot be targeted via React inline styles on the outer container alone.

## Risks / Trade-offs

- If an exceptionally long unlocalized title were ever placed in `.bsim-header-title`, it stays full-width inside `.bsim-header-id { overflow: hidden }` while `.bsim-header-level` shrinks first; all product surface titles are short (`简报` / `Brief`, `过程` / `Process`, `推演设置` / `Settings`).
