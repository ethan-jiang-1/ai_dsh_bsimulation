# Design

## Context

Exploratory live browser and `vendor/dsh` source inspection revealed 5 client-contract mismatches in the Executive Concierge intake strip (`BUG-425` through `BUG-429`): missing `TokenSpan` on `inputActions.insertText`, unresolved DSH `attachmentIds` hiding `.xlsx` attachments, dismiss short-circuit suppressing folder-import status/error banners, nonexistent icon name `IconFolderOutlineRegular` plus narrow-viewport button wrapping and cue-only double border, and missing host-default preset gating on `ImportFolderEntry` plus unhandled workspace-switch rejections.

## Bug cluster

| Card | Severity | Owner | Fix |
|---|---|---|---|
| `BUG-425` (primary) | P0 | `surfaces/intake-actions.mjs` | Capture `TokenSpan` via `captureInsertion()` before `insertText(refLine, span)`, falling back to `setDraft` when rejected |
| `BUG-426` | P1 | `surfaces/quickstart.mjs`, `registration.mjs` | Resolve `useInput().attachmentIds` via `conversation.resolveDraftAttachments(ids)` and read `att.file.name` |
| `BUG-427` | P1 | `surfaces/quickstart.mjs` | Scope `dismissedBySession` to idle guide/cues so active `intake` and `isDefaultWs` cues remain visible |
| `BUG-428` | P2 | `surfaces/quickstart.mjs`, `surfaces/intake-actions.mjs`, `shell.mjs` | Use `IconFolderOpenOutlineRegular`, `.bsim-toolbar-entry` nowrap, and `.bsim-intake-strip--cue-only` |
| `BUG-429` | P2 | `surfaces/intake-actions.mjs`, `surfaces/quickstart.mjs`, `registration.mjs` | Share host default-preset cache/gate and catch/surface rejected `onUseDefaultWorkspace()` |

## Goals / Non-Goals

- **Goals**: Match real DSH `InputActions` (`captureInsertion` + `insertText(text, span)`), `ConversationService.resolveDraftAttachments`, and `@deepseek-ai/dsh-client-ui-primitives` icon exports; preserve all feedback cues across dismiss and workspace-switch errors; keep every client source file <= 400 lines with acyclic imports.
- **Non-Goals**: Changing DSH vendor packages, altering backend ingest routes, or introducing new dictionary keys/copy.

## Decisions

1. **Acyclic preset/state sharing**: Host-default preset resolution (`readHostDefaultPreset`, `subscribeHostDefaultPreset`, `setOptionalRemote`) and `setIntakeError` live in `surfaces/intake-actions.mjs`, while `surfaces/quickstart.mjs` imports them and re-exports `setOptionalRemote` for callers — keeping the import graph strictly acyclic.
2. **Composer insertion**: `insertReferenceIntoComposer` calls `captureInsertion()` immediately after `fetch` settles so `draftRev` is fresh, invokes `insertText(refLine, span)`, and falls back to `setDraft(refLine)` if `insertText` returns `false` or `captureInsertion` is absent on a 2-arg implementation.
3. **Sync-first workspace switch wrapper**: `triggerWorkspaceSwitch` invokes `onUseDefaultWorkspace()` synchronously inside `try { Promise.resolve(...) }` so synchronous listeners see immediate invocation while both sync throws and async rejections surface via `setIntakeError`.

## Alternatives

- DOM-scraping the attachment rail for `.xlsx` filenames: rejected because DSH's `conversation` service already exposes `resolveDraftAttachments(ids)` returning typed `ComposerAttachment` objects with `.file.name`.

## Risks / Trade-offs

- Negligible: all fallback paths preserve compatibility with minimal test fixtures while enforcing exact DSH contracts in production.
