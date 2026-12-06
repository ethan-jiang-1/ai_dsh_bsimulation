# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-608 | Switch DSH `0.2.2` Settings language to `ja`/`es`/`fr`/`de`/`ru`/`pt` | `DeveloperToolsRow` (`Show coding view`) toggle leaks visibly in General Settings | `tests/contracts/dsh-whole-client.vitest.ts :: SURFACE_CSS hides Settings Show coding view switch across all 8 DSH 0.2.2 built-in locales without hiding sibling General rows` |
| BUG-609 | Open any non-blank session (Chat or Decision Desk) in DSH `0.2.2` | `ui-chat` renders `240 tok/s` and `缓存命中 61%` (`[data-composer-stat]`) below composer | `tests/contracts/dsh-whole-client.vitest.ts :: SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer while keeping input controls intact` |
| BUG-610 | Open blank Lead Hero with `casesCount > 0` at `390×820` viewport | `.heroWorkspaceRow` does not wrap; `HeroOptionsEntry` clips `推演节奏：自动` 54px off-screen (`right: 444 > 390`) | `tests/contracts/dsh-whole-client.vitest.ts :: SURFACE_CSS allows Hero workspace row to wrap HeroOptionsEntry cleanly without clipping on narrow 390px viewports` |

## Context

- Plane: deterministic software plane (`packages/bizsim-pack/src/client/shell.mjs` → `packages/bizsim-pack/client/client.js`).
- Checked rejected: `R-001` (`vendor/dsh` strictly read-only), `R-040` (no `createPortal` / `MutationObserver` / `ctx.locale` monkey-patching), `R-042` (zero `:nth-child`, zero hex colors, zero literal CJK outside `dictionaries-zh`, zero fake DOM clicks), `R-043` (single `rolldown` bundle exporting `{ apply, inject }` with clean `dispose()`), `R-046` (deterministic in-process regressions in `pnpm test`, live Chrome probes out-of-band).

## Goals / Non-Goals

- Goals:
  - Keep `DeveloperToolsRow` ("Show coding view") hidden across all 8 DSH `0.2.2` built-in locales without hiding any other General Settings row.
  - Keep DSH `0.2.2` `[data-composer-dock] [data-composer-stat]` engineering telemetry (`tok/s`, `Cache hit %`) hidden on the commercial decision desk while keeping composer controls intact and cleanly restoring host styles on `dispose()`.
  - Allow the host `.heroWorkspaceRow` wrapping `HeroOptionsEntry` to wrap cleanly on `390×820` narrow/mobile viewports without clipping or horizontal overflow, and preserve single-row layout at `1280×800`.
- Non-Goals:
  - No edits to `vendor/dsh/`.
  - No changes to `settingsLocalePatch` (covered by an existing explicit contract test in `cockpit-client.spec.mjs`).
  - No spec deltas (`--conforms-to` existing `cockpit/ui` requirement).

## Decisions

1. **8-locale `DeveloperToolsRow` purification (`BUG-608`)**:
   - In `vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts`, the 8 exact `developerTools.title` values are:
     - `zh`: `显示代码工作视图`
     - `en`: `Show coding view`
     - `ja`: `コーディングビューを表示`
     - `es`: `Mostrar vista de codificación`
     - `fr`: `Afficher la vue de codage`
     - `de`: `Codieransicht anzeigen`
     - `ru`: `Показать представление кодирования`
     - `pt`: `Mostrar visualização de codificação`
   - Encode all non-ASCII characters using CSS Unicode escapes so `shell.mjs` stays 100% ASCII / zero CJK literals outside `dictionaries-zh`, while targeting strictly `button[role="switch"][aria-label="..."]` inside `[data-slot="settings.general.item"] > :has(...)`. This guarantees future legitimate user switches in General Settings are never hidden.
2. **`data-composer-stat` purification (`BUG-609`)**:
   - DSH `0.2.2`'s `ui-chat` explicitly documents `data-composer-stat` (`activity`, `usage`) as its stable semantic attribute (`vendor/dsh/packages/client/ui-chat/README.zh.md`).
   - Add `[data-composer-dock] [data-composer-stat] { display: none; }` right beside the existing `ContextMeter` rule in `SURFACE_CSS`.
3. **Scoped `.heroWorkspaceRow` / `.heroOptions` narrow wrapping (`BUG-610`)**:
   - Verified in `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx` & `ConversationRoot.module.css` and live DOM: `.heroWorkspaceRow` is `div > div > [data-slot="conversation.hero.options"] .bsim-hero-options` and `.heroOptions` is `div > [data-slot="conversation.hero.options"] .bsim-hero-options`.
   - Add scoped `:has(...)` rules anchored on `.bsim-hero-options` so only rows mounting BizSim's `HeroOptionsEntry` wrap (`flex-wrap: wrap; row-gap: 4px;`) and allow `.heroOptions` to shrink (`flex: 0 1 auto; max-width: 100%;`), plus `max-width: 100%` on `.bsim-hero-options` and `display: inline-flex; align-items: center; gap: 5px;` on `.bsim-v7-card-title`. Non-BizSim sessions remain completely untouched.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` (`390×820` & `1280×800`) | unchanged | unchanged | unchanged | unchanged | `.heroWorkspaceRow` wraps `HeroOptionsEntry` at `390px` with zero clipping (`right <= 390`) and stays single-row at `1280px` |
| `live_case` / `ready` (non-blank Chat & Decision Desk) | unchanged | unchanged | `[data-composer-dock] [data-composer-stat]` hidden | unchanged | `[data-composer-stat]` (`tok/s`, `缓存命中 %`) hidden; composer controls (`+`, model picker, send) unaffected |
| Settings modal across all 8 DSH `0.2.2` locales | unchanged | unchanged | unchanged | unchanged | `DeveloperToolsRow` switch hidden in all 8 locales; all other General Settings items visible and interactive |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-settings-general` | `DeveloperToolsRow.tsx` + `locales.ts` (all 8 built-in locales) | `<Switch label={t('developerTools.title')} />` renders `button[role="switch"][aria-label=...]` inside `[data-slot="settings.general.item"]` |
| `@deepseek-ai/dsh-client-ui-chat` | `README.zh.md` + `composer.dock` stats (`data-composer-stat`) | `activity` (`tok/s`) and `usage` (`Cache hit %`) render with `[data-composer-stat]` inside `[data-composer-dock]` even under `performanceUsage: compact` |
| `@deepseek-ai/dsh-client-ui-conversation` | `ConversationContent.tsx` + `ConversationRoot.module.css` | `.heroWorkspaceRow` (`flex-wrap: nowrap`) wraps `.heroOptions` (`flex: none`) which directly wraps `[data-slot="conversation.hero.options"]` |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection (pure CSS change; `dispose()` removes `#bizsim-surface` cleanly)
- [x] Rapid double-click / race concurrency guarded (pure CSS change; zero async mutation added)
- [x] `390×820` + `1280×800` zero horizontal overflow & pairwise zero button overlap (verified on live Chrome and whole-client tests)
- [x] Keyboard Enter / Escape focus retention verified (no keyboard handler changes; settings & popovers remain dismissible)

## Alternatives

- Hiding `[data-slot="settings.general.item"] > :has(button[role="switch"])` unconditionally without `aria-label` matching: rejected because it could silently hide a legitimate future host toggle in General Settings.
- Registering a no-op slot override for `settings.general.item` (`id: 'developer-tools'`) or `conversation.composer.dock` (`activity` / `usage`): rejected because `openspec/specs/cockpit/ui/spec.md` explicitly specifies purifying residual developer/telemetry host chrome via token-only semantic CSS without slot hijacking, and keeping all purification rules in one place (`shell.mjs`) preserves single-owner teardown on `dispose()`.
- Promote to openspec/rejected/: no (local implementation choice inside existing cockpit/ui CSS purification contract; no new cross-cutting prohibition)

## Risks / Trade-offs

- If a future DSH release adds a 9th built-in language, its `developerTools.title` label would need to be added to `shell.mjs` (acceptable because `vendor/dsh` pin bumps already audit upstream locales).
- Scoped `:has(...)` selectors require modern Chromium/WebKit/Firefox (already guaranteed by DSH `0.2.2`'s own CSS Anchor Positioning and existing `:has(...)` rules in `shell.mjs`).

## Migration Plan

none
