# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-611 | Switch UI language (`zh` → `en`) while viewing a read-only historical case | Locked composer block reason stays frozen in Chinese while dock/brief switch to English | `tests/contracts/dsh-whole-client.vitest.ts :: installReadOnlyViewerComposerLock updates conversation.blocks reason immediately on live locale switch` |
| BUG-612 | Render `DecisionView` / `decisionDocument` on a `readonly` viewer | `WhatIfLab` renders active `带参数回对话追问`, header/ask render `回到对话拍板 →`, and `AskOptions` shows `在下方对话框中回复即可拍板` | `tests/contracts/dsh-whole-client.vitest.ts :: DecisionView masks composer draft CTAs and answer-in-composer copy on readonly viewers while preserving resume CTA` |
| BUG-613 | Open Cases Hub preview (`CaseDetailPane`) or read-only `Brief` on a pending-HITL or recorded case | Renders contradictory `在对话里回答；这里只读` and dead `请回到左侧对话区拍板 →` | `tests/contracts/dsh-whole-client.vitest.ts :: CaseDetailPane and readonly Brief hide contradictory chat-composer guidance while keeping live Brief guidance intact` |
| BUG-616 | Click `在新建对话中继续回答` on a read-only pending-HITL case (e.g. `case-h2`) | Pre-filled draft leaks raw enum `candidate_disposition：` and `QuickstartDock` pops up `还没写文档也没关系` (`ideaOnly`) | `tests/contracts/dsh-whole-client.vitest.ts :: resumePendingCaseInChat localizes HITL checkpoint without dangling colon and QuickstartDock suppresses idea-only cue on resume drafts` |

## Context

- Plane: deterministic client UI (`packages/bizsim-pack/src/client/surfaces/*` → `packages/bizsim-pack/client/client.js`).
- Checked rejected: `R-001` (`vendor/dsh` read-only), `R-040` (no `ctx.locale` private monkey-patching — use official `ctx.locale.subscribe`), `R-042` (zero literal CJK outside `dictionaries-zh*.mjs`, `--dsw-*` tokens only), `R-043` (`rolldown` bundle with clean `dispose()`), `R-046` (in-process deterministic regressions in `pnpm test`).

## Goals / Non-Goals

- Goals:
  - Keep read-only viewer composer locks synchronized with live `ctx.locale` changes and cleanly unsubscribed on `dispose()`.
  - Keep `DecisionView`, `Brief`, and `CaseDetailPane` strictly truthful about read-only / recorded / non-chat contexts while preserving all active-session CTAs and read-only pending-HITL resume paths.
  - Pre-fill clean, localized resume drafts without raw enums, dangling colons, or misleading `ideaOnly` onboarding cues.
- Non-Goals:
  - No changes to `vendor/dsh/`.
  - No changes to `dictionaries-{zh,en}.mjs` key set or existing dictionary strings.

## Decisions

1. **Locale subscription in `installReadOnlyViewerComposerLock` (`BUG-611`)**:
   - Inside `bindBlocks`, also subscribe `ctx.locale.subscribe(sync)` when available and invoke its unsubscriber in the cleanup returned to `ctx.effect`, so `blocks.set(id, { reason: tr(t, 'viewer.composerBlocked') })` updates synchronously on every locale change.
2. **Readonly masking in `DecisionView` / `decisionDocument` (`BUG-612`)**:
   - Pass `inputActions: isBlankViewer ? null : props.inputActions` in `DecisionView` for `decisionDocument` (matching `briefNotReady`).
   - In `decisionDocument`, set `canChat = !props.readonly && typeof props.openView === 'function'` and `footnote: props.readonly || ask.recorded ? null : tr(t, 'view.answerInComposer')`.
3. **Readonly propagation in `CaseDetailPane` and `briefDocument` (`BUG-613`)**:
   - Pass `readonly: true` from `CaseDetailPane` into `briefNotReady` and `briefDocument`.
   - In `briefDocument`, set `footnote: props.readonly || ask.recorded ? null : tr(t, 'brief.answer')`.
4. **Localized resume draft & `ideaOnly` cue guard (`BUG-616`)**:
   - In `resumePendingCaseInChat`, localize `hitlLabel = tr(translate, 'hitl.' + hitlType, hitlType)`, trim `question`, and strip trailing `[:\uFF1A]\s*$` when `question` is empty (ASCII-only regex).
   - At `CaseProgressDock`, `briefNotReady`, `briefDocument`, and `decisionDocument`, build a `{ type, question }` payload falling back to `vm.pendingAsk.question` / `vm.ask.question`.
   - In `QuickstartDock`, suppress `intake.cue.ideaOnly` when `draft` matches `RESUME_CASE_DRAFT_RE` (referencing an existing `runs/<slug>` case path).

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `readonly_viewer` / `readonly_resumable_hitl` | unchanged | Hides `brief.answer` & dead `brief.answerInChat`; shows `viewer.resumePendingInChat` when resumable | Hides `WhatIfLab` ask-in-chat CTA, `backToChat`, and `view.answerInComposer`; keeps local What-If & `resumePendingInChat` | unchanged | `conversation.blocks` reason refreshes live on `zh <-> en` locale switch |
| `Cases` preview (`CaseDetailPane`) | unchanged | Passes `readonly: true`; hides `brief.answer` & dead `brief.answerInChat` | unchanged | unchanged | N/A |
| Fresh Lead session after clicking `resumePendingInChat` | unchanged | unchanged | unchanged | unchanged | Pre-fills localized HITL label + resolved question (no dangling colon); `QuickstartDock` suppresses `ideaOnly` cue |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-locale` | `ctx.locale.subscribe(listener)` + `ctx.locale.setLocale(code)` | Fires listeners synchronously on locale change so `conversation.blocks.set` updates placeholder immediately |
| `@deepseek-ai/dsh-client-ui-conversation` | `conversation.blocks.set(sessionId, { reason })` | Re-renders disabled composer placeholder when `blocks.set` receives updated localized `reason` |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (clean unsubscribe on `dispose()`, pure UI guards)
- [x] `390×820` + `1280×800` zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Re-checking `conversation.blocks` via a React component effect instead of inside `installReadOnlyViewerComposerLock`: rejected because the lock must stay active even when `QuickstartDock` or `CaseProgressDock` is unmounted.
- Changing `viewer.resumePendingDraft` dictionary templates to drop `{question}`: rejected because including the pending question when present gives the user immediate context; trimming the trailing colon only when empty handles both cases cleanly without changing dictionary keys.
- Promote to openspec/rejected/: no (local client-surface alignment inside existing cockpit/ui read-only capability matrix)

## Risks / Trade-offs

- If a future `resumePendingCaseInChat` caller passes a custom non-standard `hitl.type` absent from dictionaries, `tr(translate, 'hitl.' + hitlType, hitlType)` safely falls back to the raw string without throwing.

## Migration Plan

none
