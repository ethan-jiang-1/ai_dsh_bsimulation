# Design

## Context

- Plane: deterministic software plane (browser client CSS bundle)
- Checked rejected: `R-001` (never edit `vendor/dsh`), `R-042` (token-only CSS, no hex/CJK/`:nth-child`), `R-043` (`rolldown` client bundle), `R-046` (keep live Chrome out of `pnpm test`; use 66-plugin in-process DSH test runtime).

## Goals / Non-Goals

- Goal: Ensure `[data-slot="settings.action"]` content (`SettingsDocumentAction`) computes `display: none` under DSH's real `ui-slots` inline `style="display: contents;"` wrapper.
- Non-Goal: Editing `vendor/dsh` or altering any other Settings sections.

## Decisions

- Target direct children via `[data-slot="settings.action"] > * { display: none; }`, matching the existing pattern on `[data-slot="settings.general.item"] > :has(...)`.
- Swept every `[data-slot="..."]` rule in `packages/bizsim-pack/src/client/shell.mjs`: all other hide rules already target descendants or sibling elements (`[data-testid="todo-panel"]`, `.bsim-turn-card-final`, `> :has(...)`, `> span...`); only `settings.action` targeted the `display: contents` wrapper itself.
- Delete the naive caller assumption that a `[data-slot]` rule overrides inline `display: contents` and lock it with a real 66-plugin `SettingsRoot` (`hasDocument: true`) computed-style test.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| Settings modal open (`hasDocument: true`) | unchanged | unchanged | unchanged | unchanged | `settings.action` child `display: none`; `settings.general.item` items remain visible |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-renderer` + `@deepseek-ai/dsh-client-ui-settings-general` | `scoped-slots.tsx` (`ANCHOR_STYLE = { display: 'contents' }`), `SettingsRoot`, `SettingsDocumentAction`, `settings/describe` (`hasDocument: true`) | `[data-slot="settings.action"]` carries inline `style="display: contents;"` and mounts `SettingsDocumentAction` child div |

- [x] Failure & degraded error paths (`hasDocument: false` default still cleanly renders empty slot) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (pure static CSS rule; zero mutable JS state)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (hiding a header action only frees space; verified by `dom-replay.mjs`)
- [x] Keyboard Enter / Escape focus retention verified (hiding `settings.action` children removes button from tab order cleanly without affecting modal Escape/close)

## Alternatives

- Using `!important` on `[data-slot="settings.action"]`: unnecessarily fights inline `display: contents` on the host slot anchor instead of following the sibling child-targeting convention used by `[data-slot="settings.general.item"] > :has(...)`.
- Promote to openspec/rejected/: no (local CSS selector cascade bugfix; R-001 and R-042 already cover the durable guardrails)

## Risks / Trade-offs

- If a future DSH host puts a non-BizSim button into `settings.action`, it is intentionally hidden for the BizSim executive profile; reopening would simply narrow the selector to the specific button/action.

## Migration Plan

none
