# Design: entry-concierge-polish

## Context

- Checked rejected: R-037, R-038, R-039, R-040, R-041, R-042, R-043, R-045, R-046 (`openspec/rejected/cockpit.md`)
- Touched planes: deterministic software client plane (`packages/bizsim-pack/src/client/**` + rebuilt `packages/bizsim-pack/client/client.js`).

## Goals / Non-Goals

- Goals:
  - Keep H0 locale persistence automatic even while `SettingsEntry` is hidden on blank sessions (`installHeadlessLocaleSync` in `enhancements.mjs`).
  - Converge blank-session bottom toolbar clutter (`SettingsEntry` hidden when `session.blank === true`; `ImportFolderEntry` mutually hidden while `QuickstartDock` empty guide is active).
  - Land **UX v7 Variant A** (`conversation.input.dock` 3 clean micro-cards incl. 1-click live demo `setDraft + submit()` with `composerBlock`/throw fallback, removing the 45-char prose box and 0-case `sampleBrief` dead link; `conversation.hero.options` right-aligned cases count shortcut or quiet pace trigger).
  - Soften `default-workspace` cue copy and reshape `Cases` empty state into commercial language with a folded `<details>` local-folder disclosure.
- Non-Goals:
  - Do not edit `vendor/dsh/` (`R-001`), mount overlays over `conversation.composer` (`R-038`), add standalone create forms (`R-039`), or introduce unbudgeted client modules exceeding 400 lines.

## Decisions

1. **Module size & decomposition discipline**: `registration.mjs` (386 lines) and `intake-actions.mjs` (378 lines) sit near the 400-line ceiling (`tests/contracts/client-modules.spec.mjs`). Registering `conversation.hero.options` + `installHeadlessLocaleSync` inside `enhancements.mjs` (~375 lines final) and `HeroOptionsEntry` inside `surfaces/quickstart.mjs` (~370 lines final) avoids breaking clean boundaries or breaching the 400-line limit.
2. **Real `InputActions` + `conversation.hero.options` fidelity**: `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx#L133` passes `{}` to `conversation.hero.options` whenever `sessionId !== undefined`; `HeroOptionsEntry` therefore consumes host-injected `useSessions`, `useProjection('agentPreset')`, `useCases`, `workspaces`, and `localeId` identically to `QuickstartDock`. `InputActions.submit()` (`contract/input.ts#L276`) is wrapped inside a `composerBlocked` check + `Promise.resolve(...).catch` guard so blocked models/missing `submit` safely fall back to draft population without throwing.
3. **Rule of Hooks & `null` returns**: Every conditional return (`SettingsEntry` on `session.blank === true`, `ImportFolderEntry` on active guide, `HeroOptionsEntry` on non-blank/non-Lead) happens strictly *after* all hooks run cleanly.

## UI/UX Contract

| Session / Projection State | Blank Hero Toolbar | QuickstartDock & HeroOptions | Cases Empty State | Default-Workspace Banner | Composer / Lock |
|---|---|---|---|---|---|
| S1–S2 (`blank_intake`, Lead, cases=0) | `SettingsEntry` hidden; `ImportFolderEntry` hidden while guide visible | 3 v7 micro-cards (`upload`/`idea`/`1-min demo`); `HeroOptions` shows quiet pace trigger; no `sampleBrief` dead link | — | Hidden unless on generic `default-workspace` | Native DSH composer intact; demo card calls `setDraft + submit()` (safely de-opted if blocked) |
| S3–S5 (`live_case` / draft / inbox / active) | `SettingsEntry` visible on active non-blank; `ImportFolderEntry` reveals after dismiss/draft | `QuickstartDock` switches to cue-only or hides after turn starts | — | Calm switch cue without `default-bsim-workspace` jargon | Draft inserts relative `manifestRel` without auto-send on folder import |
| S6–S7 (`readonly_viewer` / `readonly_resumable_hitl`) | `SettingsEntry` visible on non-blank viewer; `ImportFolderEntry` hidden | Non-blank hides Hero dock/options cleanly | Lists commercial cases with live/resumable cues | — | Read-only lock via `conversation.blocks` unchanged |
| S8–S9 (`Cases` 0 vs >=1, Hero >=1 case) | Mutual exclusion maintained | `HeroOptions` renders `Cases (N) ↗` + pace when `casesCount > 0` | Title «还没有商业推演案件», primary «开启第一次商业推演», local folder folded in `<details>` | Works cleanly in zh & en + custom `defaultWorkspaceName` | Opening a case routes via `uiWorkspace.openSession` / `openWorkspace` |
| S10 (`390×820` + `1280×800`, `--dsw-*`, Keyboard) | Zero pairwise button overlap | `@media (max-width: 520px)` stacks cards 1-col with `>=44px` tap target; `--dsw-*` tokens only | `<details>` & buttons reachable via `Tab`/`Enter`, `Escape` closes preview/popovers | Full `--dsw-*` dark/light compatibility | No horizontal overflow (`scrollWidth <= innerWidth`) |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-conversation` `ConversationContent.tsx#L133` | `conversation.hero.options` slot rendered right-aligned when `sessionId !== undefined` | Slot passes `{}` and receives host-injected hooks (`useSessions`, `useProjection`, `sessionId`, `cwd`) |
| `@deepseek-ai/dsh-client-ui-conversation` `contract/input.ts#L255-L277` | `InputActions` exports `{ setDraft, insertText, submit }` | Calling `setDraft` then `submit()` triggers real `SessionInputShell` submission unless blocked |
| `@deepseek-ai/dsh-client-locale` | `ctx.locale.getLocale()` (`{ active }`) + `ctx.locale.subscribe()` | Headless subscription captures live zh/en switches without requiring `SettingsEntry` DOM mount |

- [x] Failure & degraded error paths (`composerBlock`, `submit()` throw, missing optional services, picker cancel/timeout) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (dismiss toggle, `ImportFolderEntry` mutual exclusion, headless locale serialization)
- [x] `390x820` + `1280x800` zero horizontal overflow & pairwise zero button overlap verified in Playwright DOM replay
- [x] Keyboard `Tab` / `Enter` / `<details>` toggle / `Escape` focus retention verified

## Alternatives

- Always rendering `SettingsEntry` and two folder buttons to simplify state sync — rejected because it clutters the blank Hero composer toolbar and duplicates the folder action (`3 -> 1` controls cleanly improves manager clarity while headless locale sync preserves `H0` locale fidelity).
- Promote to openspec/rejected/: no (standard UI slot and dictionary convergence on existing `cockpit/ui` contract)

## Risks / Trade-offs

- Hiding `SettingsEntry` on `blank` requires `dom-replay.mjs` and client tests targeting `SettingsEntry` popover mechanics to pass non-blank session fixtures, while blank-Hero tests verify mutual exclusion and v7 cards cleanly.

## Migration Plan

none
