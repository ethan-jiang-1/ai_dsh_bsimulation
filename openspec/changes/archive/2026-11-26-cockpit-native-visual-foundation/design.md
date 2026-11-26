# Design: cockpit-native-visual-foundation

## Context

`packages/bizsim-pack/src/client/client.js` is built by concatenating ES modules listed in `tools/build/client.mjs` inside a `window.__ModuleLoader__.load({ factory(require) { ... } })` wrapper. DSH (`vendor/dsh/packages/client/web/src/platform.ts`) exposes `@deepseek-ai/dsh-client-ui-primitives` directly through `require` without requiring any runtime npm dependency in the pack manifest. Meanwhile, keyless repository contract tests call `createClient(react)` directly in Node without DSH present.

## Goals / Non-Goals

- **Goals**:
  - Fix `--dsw-alias-label-error` → `--dsw-alias-state-error-primary` and align typography, `0.5px` hairlines, `--dsw-radius-*` corners, semantic `-tertiary` soft fills, and `--dsw-alias-link` / `--dsw-alias-state-business-primary` accents with `vendor/dsh/docs/web-styling.md` and `ui-radius.md`.
  - Introduce a thin adapter `dsh-primitives.mjs` fed by optional `primitives` in `createClient(react, primitives)` so native DSH `ui-primitives` render in DSH and clean HTML/token fallbacks render in keyless tests or future partial DSH changes.
  - Open `FINAL.md` and key evidence artifacts (`basis/BASIS.md`, `scenarios/SCENARIOS.md`, `assessment/ASSESSMENT.md`, `panel/PANEL.md`) inside DSH's native `ui-sidebar-documentpreview` via `ctx.sidebarRight.openResource(sessionFileAddress(...), { preferNewPane: true })`, preserving `/bizsim/final` fallback.
  - Supply `BizSimMark` on `guide[0].icon` and root-scoped `conversation.hero.brand.mark` (`priority: -1`, mark-only).
- **Non-Goals**:
  - No `vendor/dsh` edits; no `@deepseek-ai/dsh-client-ui-dockkit` usage; no new runtime npm deps.
  - Do not alter the 4-tab topology or introduce left-sidebar `Cases` / ambient conversation slots in Change 1/3 (those land cleanly in Changes 2/3 and 3/3).
  - Do not add React hooks inside `briefDocument`, `decisionDocument`, or `processDocument` (which tests invoke directly as pure element-tree builders).

## Decisions

1. **D57 evolution via shell-static `require` + thin fallback adapter**:
   - `buildClient()` calls `require('@deepseek-ai/dsh-client-ui-primitives')` inside `try/catch` and passes the result to `createClient(react, primitives)`.
   - `dsh-primitives.mjs` checks each primitive symbol at render time (`DshButton`, `DshTag`, `DshStateDot`, `DshMarkdown`, `DshPathLabel`, plus helper wrappers `DshSegmentedTabs`, `DshSegmentedControl`, `DshInput`, `DshMenuSurface`, `DshTooltip` for upcoming changes) and falls back to token-styled HTML elements if absent.
2. **Exact DSH session file URI grammar**:
   - Port the pure string builder from `vendor/dsh/packages/util/workspace-path/lib/types/file-address.js` (`sessionFileAddress(sessionId, filePath)`) with segment encoding (`encodeURIComponent(seg).replace(/%3A/gi, ':')`), backslash-to-forward-slash normalization, and leading `./` stripping, producing `dsh-resource://file/session/<id>/<path>`.
   - `FinalLink` retains a valid `/bizsim/final` `href` so opening in a new tab still works when `sidebarRight.openResource` or `runPath`/`sessionId` is absent.
3. **Hero branding strictly scoped to `conversation.hero.brand.mark`**:
   - Registers root-scoped `conversation.hero.brand.mark` at `priority: -1` returning `<BizSimMark size={props.size} className={props.className} />`. Hero headlines, badges, and layout stay 100% host-owned.

## Alternatives

- **Direct npm dependency on `@deepseek-ai/dsh-client-ui-primitives`**: Rejected; violates `host-boundary` zero-runtime-dep distribution contract and fails standalone tarball installation (`pack-install`).
- **CSS-only polish without `ui-primitives`**: Rejected; buttons, icons, tags, phase dots, and markdown reasons would still diverge from DSH interaction states, focus rings, KaTeX/GFM rendering, and future host visual upgrades.
- **Replacing `sidebar.right.tab.guide` to draw custom Start cards**: Rejected; breaks natural inheritance when DSH updates its Start page.

## Risks / Trade-offs

- **Style/markup divergence between `ui-primitives` path and HTML fallback**: Mitigated by keeping test assertions focused on semantic text, roles, attributes, and exposed adapter predicates (`hasDshPrimitives`), plus testing both `mockPrimitives` and `null` modes in `cockpit-client.spec.mjs` and `client-modules.spec.mjs`.
- **Module line budget (<=400 lines)**: Keep `dsh-primitives.mjs` compact and keep `brief.mjs` under 400 lines when adding evidence links and hierarchy upgrades.

## Migration Plan

- Pure additive/backward-compatible change (`createClient(react)` keeps second parameter optional). Removing the `conversation.hero.brand.mark` registration or `require('@deepseek-ai/dsh-client-ui-primitives')` reverses cleanly with zero data migration.
