# Proposal: fix-intake-client-dsh-contract

## Why

Live exploratory testing against the real DSH Web GUI and `vendor/dsh` client contracts uncovered 5 contract defects in the Executive Concierge intake surface:
- `BUG-425` (P0): `importFolderForSession` calls `inputActions.insertText(refLine)` without a `TokenSpan` from `captureInsertion()`, causing real DSH `InputFacade.insertText(text, span)` to throw `TypeError: Cannot read properties of undefined (reading 'draftRev')` and flip a succeeded folder import into `errorCode: 'network'`.
- `BUG-426` (P1): `QuickstartDock` inspects non-existent `props.input.attachments` instead of resolving DSH `useInput().attachmentIds` via `conversation.resolveDraftAttachments(ids)`, showing the green ready cue for standalone `.xlsx` files dropped into DSH's native attachment rail.
- `BUG-427` (P1): Dismissing `QuickstartDock` via `×` returns `null` before checking active folder-import state (`importing`/`ready`/`error`) or `default-workspace` recovery, silencing all feedback from `ImportFolderEntry`.
- `BUG-428` (P2): Both folder buttons request nonexistent `IconFolderOutlineRegular` instead of `IconFolderOpenOutlineRegular`, `ImportFolderEntry` wraps onto two lines at 390px, and cue-only `QuickstartDock` renders a nested double border.
- `BUG-429` (P2): `ImportFolderEntry` omits the host default preset gate when `agentPreset` is unset, and `QuickstartDock` drops rejected promises from `onUseDefaultWorkspace()`.

Cards: [`BUG-425-intake-insert-text-missing-span`](../../../_backlog/bugs/BUG-425-intake-insert-text-missing-span.md), [`BUG-426-quickstart-excel-attachment-blind`](../../../_backlog/bugs/BUG-426-quickstart-excel-attachment-blind.md), [`BUG-427-quickstart-dismiss-hides-folder-feedback`](../../../_backlog/bugs/BUG-427-quickstart-dismiss-hides-folder-feedback.md), [`BUG-428-intake-missing-folder-icon-and-narrow-wrap`](../../../_backlog/bugs/BUG-428-intake-missing-folder-icon-and-narrow-wrap.md), [`BUG-429-import-entry-preset-guard-and-ws-catch`](../../../_backlog/bugs/BUG-429-import-entry-preset-guard-and-ws-catch.md).

## 可观察断言

- 入口: DSH Web GUI blank Lead session (`QuickstartDock` on `conversation.input.dock`, `ImportFolderEntry` on `conversation.input.left`).
- 看到: Folder import captures a fresh `TokenSpan` and inserts `manifestRel` without throwing; attaching `.xlsx` via DSH native file rail renders the amber Excel guidance instead of green `docReady`; dismissing the idle guide still displays active folder-import status/errors; folder buttons show `IconFolderOpenOutlineRegular` without wrapping at 390px and cue-only strip renders a single border; `ImportFolderEntry` stays hidden on non-Lead default profiles and workspace-switch rejections surface an error cue.
- 反例: Reverting any of the 5 fix hunks fails its dedicated regression test in `tests/contracts/cockpit-intake-concierge.spec.mjs` RED under `pnpm backlog:prove-red`.

## What Changes

- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`: capture `TokenSpan` via `captureInsertion()` before `insertText(refLine, span)` with `setDraft` fallback; share host default-preset cache + `setIntakeError`; use `IconFolderOpenOutlineRegular` and `.bsim-toolbar-entry`.
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`: resolve `useInput().attachmentIds` via `resolveDraftAttachments` for Excel detection; keep active `intake` / `isDefaultWs` cues visible when idle guide is dismissed; use `IconFolderOpenOutlineRegular` and `.bsim-intake-strip--cue-only`; catch and surface rejected `onUseDefaultWorkspace()`.
- `packages/bizsim-pack/src/client/registration.mjs`: inject `resolveDraftAttachments` (from `ctx.get('conversation')`) into `QuickstartDock` and `resolveRemote` into `ImportFolderEntry`.
- `packages/bizsim-pack/src/client/shell.mjs`: add `.bsim-toolbar-entry` nowrap, `.bsim-entry-split` nowrap, and `.bsim-intake-strip--cue-only` borderless cue container.
- `packages/bizsim-pack/client/client.js` & `tests/contracts/cockpit-intake-concierge.spec.mjs`: rebuild bundle and add 5 permanent per-bug regression tests.
- 明确不做：modifying `vendor/dsh/` or changing Host `/bizsim/intake/import` or format-ingest backend modules (`BUG-430..432` belong to separate contract families).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-intake-concierge.spec.mjs`.
- Compatibility: backward-compatible with unit fixtures supplying `props.input.attachments` or 1-arg `insertText` mocks while matching real DSH `InputFacade` and `ConversationService` contracts at runtime.
- Acceptance: `BUG-425..429` all verified RED -> GREEN via `pnpm backlog:prove-red`, `pnpm test:client:whole` green, and live isolated-GUI screenshots verified.

## Decomposition

- source_issue: `BUG-425-intake-insert-text-missing-span`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-426-quickstart-excel-attachment-blind`, `BUG-427-quickstart-dismiss-hides-folder-feedback`, `BUG-428-intake-missing-folder-icon-and-narrow-wrap`, `BUG-429-import-entry-preset-guard-and-ws-catch`
- why_this_many: single contract family (Executive Concierge client slots & DSH `ui-conversation`/`ui-primitives` contracts) sharing the same 4 client files and `cockpit/ui` requirement.
- not_split_because: all 5 bugs live in the same intake client seam (`quickstart.mjs` + `intake-actions.mjs` + `registration.mjs` + `shell.mjs`) and share host-default preset + session intake state.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- seam: ui
- bounded question: Do `QuickstartDock` and `ImportFolderEntry` honor real DSH `InputActions`, `ConversationService.resolveDraftAttachments`, and `ui-primitives` icon/slot contracts under live runtime conditions?
- adjacent contracts: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`.
- evidence seam: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `pnpm backlog:prove-red`.
- not in scope: pure-Node PDF/OOXML extraction (`BUG-430..431`) and case tar export (`BUG-432`).
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- discovery entry: DSH Web GUI blank Lead session (`QuickstartDock`, `ImportFolderEntry`)
- earliest capture layer: `tests/contracts/cockpit-intake-concierge.spec.mjs` + `pnpm test:client:whole`
