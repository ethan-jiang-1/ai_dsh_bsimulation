# Design

## Context

- Touched plane: deterministic software plane (DSH Web browser client plugin in `packages/bizsim-pack/src/client/`).
- DSH `EmptyHero.tsx` (`vendor/dsh/packages/client/ui-conversation/src/client/skeleton/EmptyHero.tsx#L137-L157`) renders `.headline` with two children:
  1. `<span className={css.fishHitbox}>` hosting `{renderSlot('conversation.hero.brand.mark', { size: 34, className: css.fish }, { fallback: <HeroFish hovering={hovering} /> })}`
  2. `<span className={css.titleGroup}>` hardcoding `<span>{t('hero.headline')}</span>` and `<span className={css.previewBadge}>{t('hero.preview')}</span>` from `ui-conversation`'s `'conversation'` locale namespace.
- `ui-renderer` (`vendor/dsh/packages/client/ui-renderer/src/client/scoped-slots.tsx#L1089-L1098`) wraps every slot render site in an explicit anchor contract: `<Anchor data-slot="conversation.hero.brand.mark" style={{ display: 'contents' }}>`.
- `vendor/dsh` is strictly read-only (`CHARTER.md` §1), `LocaleRuntime.register` throws on duplicate `(ns, locale)` registrations (`locale/src/client/index.ts#L415-L418`), `registerFactory` forbids re-registering `conversation.content`, and `conversation.composer` skips `sessionId === undefined` (`fallbackOnly: true`).

## Goals / Non-Goals

Goals:
- Replace the blank-session Hero text (`探索未至之境 预览版` / `Into the Unknown Preview`) with BizSim bilingual branding (`商业推演工作台` + `BizSim` in `zh`; `Business Simulation` + `BizSim` in `en`) without touching `vendor/dsh/`.
- Keep `sidebar.brand.mark` and `sidebar.brand.name` unchanged.
- Preserve `SlotOutlet` mount/unmount lifecycle and clean `dispose()` restoration, bilingual `ctx.locale` reactivity, accessibility (hiding host default text with `display: none` so screen readers do not read it), responsive wrapping in `.headline`, and zero extra `window.__ModuleLoader__` imports (`['react', '@deepseek-ai/dsh-client-ui-primitives']`).

Non-Goals:
- Do not modify `vendor/dsh/`.
- Do not take over `document.title` (remains `DSH` `AppFrame`-owned per D41).
- Do not patch `ctx.locale` private properties or run a global `MutationObserver`.

## Decisions

1. **Dedicated `BizSimHeroMark` for `conversation.hero.brand.mark` (Option B2)**:
   - `registration.mjs` passes `BizSimMark` to `sidebar.brand.mark` and `BizSimHeroMark` (injected with `t: t`) to `conversation.hero.brand.mark` (`priority: -1`).
   - `BizSimHeroMark` renders `<span data-bizsim-hero-mark="" style={{ display: 'contents' }}>` containing `<span className="bsim-hero-brand-icon"><BizSimMark size={size} /></span>` (without forwarding `props.className` `css.fish` so hover animation does not wobble the compass) and `<span className="bsim-hero-brand-title-group"><span>{tr(t, 'hero.headline')}</span><span className="bsim-hero-brand-badge">{tr(t, 'hero.badge')}</span></span>`.
2. **Scoped `[data-slot]` anchor CSS hiding & flex pass-through**:
   - In `shell.mjs` (`SURFACE_CSS`), target the exact direct parent of `[data-slot="conversation.hero.brand.mark"]` only when `[data-bizsim-hero-mark]` is mounted inside it:
     - `span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) { display: contents; }` — dissolves `fishHitbox`'s flex item box so `.bsim-hero-brand-icon` and `.bsim-hero-brand-title-group` participate directly in `.headline`'s flex wrap and `column-gap: 10px` / `row-gap: 12px` geometry.
     - `span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) + span { display: none; }` — hides DSH's adjacent `.titleGroup` visually and from the accessibility tree without mutating any React-owned DOM node (`HeroShell` hover re-renders cannot overwrite it).
3. **Bilingual copy per `cockpit-copy.md`**:
   - `zh`: `'hero.headline': '商业推演工作台'`, `'hero.badge': 'BizSim'`
   - `en`: `'hero.headline': 'Business Simulation'`, `'hero.badge': 'BizSim'`
   - `BizSim` stays untranslated (`cockpit-copy.md` Rule #6); prose translates (`Rule #1`). Placed concisely in `dictionaries-{zh,en}.mjs` within the 400-line module budget.
4. **Explicit retirement condition (recorded in `D153`)**:
   - If a future `vendor/dsh` upgrade exposes a dedicated Hero title/headline slot (e.g. `conversation.hero.title`), retire the `[data-slot]` sibling CSS rule and register directly in that slot.

## Alternatives

- **Option B1 (`react-dom` `createPortal` into `.headline`)**: Requires adding `react-dom` to `tools/build/client.mjs` loader requires (breaking existing `client-modules.spec.mjs` require assertion and `createClient(React)` 1-arg test callers) and DOM parent ref traversal; B2 achieves the same flex geometry via `display: contents` with pure declarative React and zero extra dependencies.
- **Option C (CSS variables + `::after` pseudo-elements)**: Text is non-selectable and fragile in accessibility trees.
- **Locale private `dicts` monkey-patch / `MutationObserver` / `conversation.composer` takeover**: Rejected due to private-field fragility, React reconciliation flicker, and `fallbackOnly: sessionId === undefined` bypass.

## Risks / Trade-offs

- **Adjacent-sibling structure coupling**: `span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) + span` assumes `EmptyHero.tsx` keeps `.fishHitbox` and `.titleGroup` as adjacent `<span>` siblings inside `.headline`. Mitigated by pinning this exact selector against real `vendor/dsh` `EmptyHero` in `dsh-whole-client.vitest.ts` and live DSH Web E2E checks, and registering `D153` to retire on upstream slot availability.

## Migration Plan

none — additive client bundle update; existing runs, profiles, and bundles stay compatible.
