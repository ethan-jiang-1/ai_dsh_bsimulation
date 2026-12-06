# Design

## Context

- Touched plane: deterministic software plane (BizSim browser client under `packages/bizsim-pack/src/client/` and prebuilt `packages/bizsim-pack/client/client.js`).
- Checked rejected: `R-001` (`vendor/dsh` read-only — verified real host DOM and service interfaces directly), `R-037` (cockpit strictly read-only), `R-038` (native DSH composer untouched), `R-040` (zero `createPortal` / `MutationObserver` / `document.title` takeover), `R-041` (keep `sidebar.right.tab.guide` additive at `order: 5`, no optional services in top-level `inject`), `R-042` (zero fake DOM clicks to switch `conversation.view`, pure `--dsw-*` tokens with zero hex, zero CJK literals outside `zh` dictionaries — CSS match for Chinese `DeveloperToolsRow` `aria-label` uses CSS hex escapes `\663e \793a ...`), `R-043` (rebuild via `pnpm build:client` keeping `{ apply, inject }` exports only).

## Goals / Non-Goals

- Goals:
  - Establish clean orthogonal 3-zone IA: wide main canvas owns `Chat | Decision` views; narrow right sidebar (`CockpitHub`) owns `Brief | Process` tabs (with `settings` cleanly reachable as a secondary panel with return-to-brief bar, never polluting primary segmented tabs, and zero ghost `decision` branch).
  - Eliminate active-run visual collisions: single-line commercial `CaseProgressDock` + conditional `:has(.bsim-dock)` hiding of `TodoPanel`; hide `SettingsEntry` on case-bound sessions; deduplicate `DeliverableTurnCard`'s `FINAL` preview button when DSH `ui-deliverables` `[data-presented-files-row]` is already mounted in the same `turnTail`.
  - Upgrade active `briefNotReady` from an error-like missing-field box into a live progress card showing business question, step rail, and pending HITL ask.
  - Promote additive guide entry to `order: 5`, slim `SessionHeaderChip` popover to 3 items, and suppress residual developer/telemetry chrome (`settings.action`, `DeveloperToolsRow`, `ContextMeter`, `ModelSelect` outer effort suffix) with stable semantic CSS selectors.
- Non-Goals:
  - Adding fake DOM click handlers to simulate switching `conversation.view` (`R-042`).
  - Rewriting the 14 commercial vocabulary items, `Cases` cards, `Process` sections, or host projection payloads (scoped to Change 3 `desk-commercial-language-and-closures`).

## Decisions

1. **Remove ghost `decision` section from `CockpitHub` and converge primary tabs to `['brief', 'process']`**:
   - Verified in `vendor/dsh/packages/client/ui-conversation/src/client/apply.ts#L394-L454` and `stores.ts`: `conversationStore` (`setView` / `openView`) is private to `ui-conversation` and not exposed as a Cordis service to `sidebar.right`. Because `R-042` forbids fake DOM clicks, `CockpitHub` drops the ghost `decision` section cleanly (Decision Studio lives solely in the native main-canvas `conversation.view` tab right next to `Chat`), and `Brief` renders no broken sidebar-studio trigger unless an explicit native `onOpenDecision` is provided.
   - `normalizeHubSection` accepts `'brief' | 'process' | 'settings'` (mapping unknown/legacy `'decision'` safely back to `'brief'`). `DshSegmentedTabs` always shows strictly `['brief', 'process']`; when `section === 'settings'` (entered via `HeroOptionsEntry`, `SessionHeaderChip`, `/bizsim`, or explicit navigation), a compact secondary header bar with `← 返回简报` / `Back to Brief` renders above `<SettingsTab embedded />`, and clicking either primary tab immediately exits settings.
2. **Hide `SettingsEntry` on case-bound sessions via passive projection read**:
   - `SettingsEntry` already returns `null` on `blank === true` sessions; now it also calls `usePassiveProjection(props.sessionId)` (zero extra network fetches) and returns `null` whenever a bound run is active (`cached && !cached.noCase && cached.data && cached.data.run && !cached.data.error`). Pre-H0 sessions (before case init, where `_run-settings.json` applies) and unit tests without a bound run continue working identically, while `installHeadlessLocaleSync` keeps persisting locale unconditionally.
3. **Conditional zero-collateral semantic CSS rules in `shell.mjs`**:
   - All 6 CSS rules rely exclusively on verified `vendor/dsh` semantic DOM attributes and ARIA roles (zero `:nth-child`, zero CSS-module hashes, zero hex colors, zero CJK literals in JS):
     - `[data-slot="conversation.input.dock"]:has(.bsim-dock) [data-testid="todo-panel"] { display: none; }` (`TodoPanel.tsx#L70`)
     - `[data-slot="conversation.chat.turnTail"]:has([data-presented-files-row]) .bsim-turn-card-final { display: none; }` (`Deliverables.tsx#L107`)
     - `[data-slot="settings.action"] { display: none; }` (`ui-settings-general/src/client/index.ts#L234`)
     - `[data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\663e \793a \4ee3 \7801 \5de5 \4f5c \89c6 \56fe"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Show coding view"]) { display: none; }` (`DeveloperToolsRow.tsx#L30`, `locales.ts#L31,L79`)
     - `[data-composer-dock] > span:has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"]) { display: none; }` (`InputBar.tsx#L520`, `ContextMeter.tsx#L109-L119`)
     - `[data-slot="conversation.input.model"] button[aria-haspopup="menu"] > span:has([data-model-id]) + span:not([data-state]) { display: none; }` (`ModelSelect.tsx#L485-L491`, `StateDot.tsx#L53`)
4. **Live active-run `briefNotReady` card**:
   - When `p.run && p.run.phase && p.run.phase !== 'closed'` and `!unreadable`, render an active live-progress header (`brief.inProgress`), optional business question (`p.run.question`), filtered `p.process.steps` dot rail, pending HITL card + action CTA, remaining milestone items, and folded `NotReadyTechDetails`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` | unchanged (`3/3`) | `brief.noCase` calm state | `no-case` | `no-case` | `SettingsEntry` hidden; `QuickstartDock` + `HeroOptionsEntry` visible |
| `not_ready` (active run) | unchanged | Live `brief.inProgress` card with step rail, question summary, folded tech details | `briefNotReady` with chat draft CTA | active phase rail | `SettingsEntry` hidden (bound run); single-line `CaseProgressDock` + `TodoPanel` hidden |
| `not_ready + HITL` | unchanged | Live card + highlighted pending HITL ask + resume/draft CTA | pending HITL + resume CTA | pending HITL row | `CaseProgressDock` shows warm HITL badge + single Brief CTA |
| `ready` / `ready_with_gaps` | unchanged | Executive Brief (no ghost sidebar Decision button); right sidebar `Brief \| Process` only | Wide main-canvas Studio | process ledger | `DeliverableTurnCard` deduplicates `FINAL` button when `ui-deliverables` `[data-presented-files-row]` is mounted |
| `readonly` (historical viewer) | unchanged | Readonly brief + resume CTA if pending HITL | Readonly Studio | process ledger | Readonly `CaseProgressDock` with `<= 2` buttons (`Brief`/`Resume` + `New sim`) + composer lock |
| `legacy` / `error` / `unreadable` | unchanged | Explicit legacy / error / unreadable attribution + `FinalLink` | Explicit legacy/error | Explicit degraded banner | `SettingsEntry` hidden on bound run; safe fallback without crash |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `conversation.input.dock` + `TodoPanel` | `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/TodoPanel.tsx#L70` (`data-testid="todo-panel"`) | Shares `[data-slot="conversation.input.dock"]` with `.bsim-dock`; `:has(.bsim-dock)` scopes hide strictly to BizSim case sessions |
| `conversation.chat.turnTail` + `ui-deliverables` | `vendor/dsh/packages/client/ui-deliverables/src/client/Deliverables.tsx#L107` (`data-presented-files-row`) | Native `DeliverablesTail` emits `[data-presented-files-row]` in same `[data-slot="conversation.chat.turnTail"]` |
| `settings.action` & `DeveloperToolsRow` | `vendor/dsh/packages/client/ui-settings-general/src/client/index.ts#L234`, `DeveloperToolsRow.tsx#L30`, `locales.ts#L31,L79` | `settings.action` only holds `open-document`; `DeveloperToolsRow` renders `<Switch>` (`button[role="switch"]`) with exact zh/en `aria-label` |
| `ContextMeter` & `ModelSelect` | `InputBar.tsx#L520`, `ContextMeter.tsx#L109-L119`, `ModelSelect.tsx#L485-L491`, `StateDot.tsx#L53` | `ContextMeter` is direct `<span>` in `[data-composer-dock]`; `triggerEffort` is bare `<span>` directly following `span:has([data-model-id])`; `StateDot` ongoing is `<svg data-state="ongoing">` |
| `conversation.view` & `sidebar.right.tab.guide` | `ui-conversation/src/client/apply.ts#L394-L454`, `stores.ts` | `openView` is slot-private (no cross-surface Cordis service); `sidebarRightTabs.register` supports additive `guide` with `order: 5` (`R-041`) |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable / unreadable brief) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified

## Alternatives

- Clicking `[data-conversation-tabs]` DOM buttons programmatically from `Brief` / `CaseProgressDock` to jump to `DecisionView`: rejected directly under `R-042` ("zero fake DOM clicks").
- Unregistering `bizsim-settings-entry` entirely from `conversation.input.left`: rejected because pre-H0 chat sessions (before a case is bound) legitimately benefit from workspace run-settings access, whereas hiding `SettingsEntry` on `blank === true` and case-bound sessions eliminates active-run confusion cleanly.
- Promote to openspec/rejected/: no (all rejected routes already covered by active R-040, R-041, R-042)

## Risks / Trade-offs

- Risk: CSS `:has(...)` rules depend on upstream DSH semantic attributes (`data-testid="todo-panel"`, `data-presented-files-row`, `data-model-id`, `data-composer-dock`, `aria-label`). Mitigation: every selector is derived from verified `vendor/dsh` source lines and pinned by unit + real-46-plugin `dsh-whole-client.vitest.ts` DOM assertions so any upstream rename fails loudly.
- Risk: Existing unit tests checking `CockpitHub` 3-tab list or `SessionHeaderChip` 5-button popover will need updating to match the purified UX v8 contract. Mitigation: update those tests intentionally as RED→GREEN contract assertions first.

## Migration Plan

none (pure browser client layout and styling update; rebuild `packages/bizsim-pack/client/client.js`).
