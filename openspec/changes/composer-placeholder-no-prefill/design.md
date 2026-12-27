# Design

## Context

- Touched DSH plugin plane: **deterministic software plane** (`packages/bizsim-pack/src/client/`).
- Checked rejected: `R-038` (keep native composer intact, never take over `conversation.composer`), `R-040` (no `createPortal` / `MutationObserver` / private monkey-patching / `::after` text), `R-041` (keep top-level `inject` mandatory-only, resolve optional services defensively via `ctx.get(...)`), `R-042` (token-only CSS, bilingual dictionary key parity, zero literal CJK/English UI copy).

## Goals / Non-Goals

- Goals:
  - Keep DSH's native composer empty on blank Lead sessions and supply localized non-interactive guidance via `conversation.input.placeholder`.
  - Switch placeholder copy (default blank vs idea guide) when clicking the second Quickstart card without invoking `setDraft` or submitting.
  - Reuse one pure selector helper (`selectBlankLeadPlaceholder`) across `QuickstartDock` and the placeholder slot registration so the 4-guard isolation never drifts.
  - Delete dead blank-composer prefill dictionary keys (`intake.draft.noDoc`, `quickstart.prompt.*`).
- Non-Goals:
  - Do not edit `vendor/dsh/` or interfere with DSH's `readConversationDraft` persistence.
  - Do not alter folder import `insertText(refLine, span)` or active/closed case draft CTAs (`Brief`, `WhatIfLab`, `CashflowLab`).

## Decisions

1. **Native chain slot (`conversation.input.placeholder`)**: Register at `priority: -1` with `locale: NS` in `registration.tsx`, matching DSH's documented idiom (`vendor/dsh/apps/web/tests/fixtures/plugins/demo-composer-review-session/client.js`). The `select` callback reads `ctx.sessions.list.getSnapshot().byId[sessionId]` and `store[cwdKey(...)]`, delegating to `selectBlankLeadPlaceholder`. Re-register cleanly whenever `subscribeHostDefaultPreset`, `subscribeViewSessions`, or `onStoreData` fires, disposing all listeners on fiber teardown.
2. **Per-session placeholder mode in `intake-actions.tsx`**: Store `composerPlaceholderModeBySession` (`'default' | 'idea'`) beside `intakeBySession`, reusing `intakeListeners` for reactivity and clearing on `resetIntakeState()`.
3. **Idea card toggles guidance instead of calling `setDraft`**: Clicking the second card toggles `setComposerPlaceholderMode(sid, ideaActive ? 'default' : 'idea')`, sets `aria-pressed={ideaActive}`, applies token-only `.bsim-v7-card--active`, and displays `intake.cue.ideaOnly` in `renderCueBanner` when no draft/doc/higher-priority cue is present.
4. **Clean deletion of dead prefill keys**: Remove `intake.draft.noDoc` and unused `quickstart.prompt.{expansion,pricing,channel}` from both `zh` and `en` intake dictionaries.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | unaffected | unaffected | unaffected | unaffected | Blank Lead: empty composer + `conversation.input.placeholder` (`blank` / `idea`); non-Lead / non-blank / bound / viewer: `select` returns `null` (host default preserved); active-case draft CTAs unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `conversation.input.placeholder` | `vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts:345` (`kind: 'chain'`, `scope: 'session'`, `inline: true`) | `InputBar.tsx` passes `placeholderSessionId={editable && !canSteerQueue ? sessionId : undefined}` to `DraftEditor.tsx`, which renders `renderSlotChain('conversation.input.placeholder', { sessionId }, { fallback: placeholderText })` and binds `aria-labelledby` to the visible hint |

- [x] Failure & degraded error paths (missing `sessions.list`, absent `sessionId`, missing `store` entry) return `null` cleanly without throwing
- [x] Rapid double-click on idea card deterministically toggles `'default' <-> 'idea'` synchronously with zero async race
- [x] Token-only CSS (`.bsim-v7-card--active`), zero hex colors, zero layout change at 390x820 / 1280x800
- [x] Idea card exposes `aria-pressed={ideaActive}` and `ComposerPlaceholder` carries semantic `data-bizsim-placeholder={mode}`

## Alternatives

- **CSS `::placeholder` / pseudo-element overlay**: Rejected — violates `R-040`/`R-042` (unselectable / poor accessibility / fights DSH's Lexical contenteditable `DraftEditor`).
- **Keep `setDraft` prefill with shorter copy**: Rejected — still writes editable text into Lexical and persists across browser reloads via DSH's `readConversationDraft`, violating `BUG-1202` contract.
- Promote to openspec/rejected/: no (local fix reusing existing R-038, R-040, R-042 rules)

## Risks / Trade-offs

- Calling `dispose()` + `registerPlaceholder()` on store/preset/view events re-evaluates the chain slot cleanly when a blank session transitions into a bound case or resolves its host default preset. Keeping the `select` callback pure (read-only snapshot lookup) ensures zero side effects and matches DSH's `ChainSelect` contract.

## Migration Plan

none (pure client UI fix; zero schema/profile/storage migration).
