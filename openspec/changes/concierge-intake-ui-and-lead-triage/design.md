# Design

## Context

This change touches **both** plugin planes while keeping `vendor/dsh/` 100% read-only:
1. **Deterministic software / Web UI plane** (`packages/bizsim-pack/src/client/**` -> `client/client.js` built by `pnpm build:client`):
   - Every `.mjs` module under `src/client/` must stay <= 400 lines and be registered in `src/client/README.md`.
   - `dictionaries-zh.mjs` is currently at 399 lines; adding intake copy requires splitting intake keys into `dictionaries-zh-intake.mjs` and `dictionaries-en-intake.mjs` merged into `ZH` and `EN`.
   - Zero hex colors (token-only `--dsw-*`), zero literal `runs/` strings in client source, zero CJK literals outside `dictionaries-zh*.mjs`, and exact `{ apply, inject }` bundle export.
2. **Model-visible agent plane** (`packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`):
   - Hard resident byte ceilings: `lead.patchBytes <= 6200` (currently 5833), `totals.patchBytes <= 16500` (currently 16144), `totals.skillCatalogBytes <= 2200` (currently 1693).
   - `carrier-consistency.spec.mjs` enforces that every `bsim <cmd>` referenced in skills exists in `COMMANDS` (`ingest` and `init` are both registered!) and zero repository-checkout paths leak into shipped prompts/skills.

## Goals / Non-Goals

**Goals**:
1. Maximize reuse of DSH native primitives and slots (`conversation.hero.brand.mark`, `conversation.input.dock`, `conversation.input.left`, native `InputBar`, `ComposerAttachments`, `uiWorkspace.pickDirectory()`, `uiWorkspace.startSession()`, `ui-user-questions`, and BizSim's native `Cases` / `DecisionView`).
2. Communicate the closed single-BP format set (`Word / PDF / PPT / MD / TXT`, excluding standalone Excel) vs multi-file project folder (`导入资料文件夹`) clearly without engineering jargon.
3. Connect the native folder button directly to `ctx.uiWorkspace.pickDirectory()` -> `POST /bizsim/intake/import`, display converted/scanned/skipped summary inline, and insert only the Host-returned workspace-relative `manifestRel` into the composer.
4. Show gentle reactive cues (doc-only, idea-only, standalone Excel warning, `default-workspace` one-click recovery via `useDefaultBsimWorkspace`) without ever locking DSH's native Send button.
5. Fix the `case-rich` blank read-only viewer hijack in `CaseProgressDock` by rendering a clean read-only handoff banner with `Open brief` and `+ Start new simulation` whenever `session.blank === true`.
6. Update Lead preset & `start` skill to invoke `create_goal` when substantive intake/framing begins, convert binary attachments with `bsim ingest`, freeze staged inboxes with `bsim init --inbox` + case-relative `input/materials/...` `SRC-2..N`, and triage all three intake paths through plain-language DSH native `ask_user_question` cards.

**Non-Goals**:
- Never take over `conversation.composer` (`overlay: true`) or duplicate DSH's textarea/drag-drop/attachment bar.
- Never build a shadow What-If modal or fake folder/3-question dialog.
- Never modify `vendor/dsh/`.

## Decisions

1. **Bilingual dictionary split (`dictionaries-zh-intake.mjs` / `dictionaries-en-intake.mjs`)**:
   - Export `ZH_INTAKE` and `EN_INTAKE` containing all new `hero.subtitle`, `intake.*`, and `ambient.readonly*` keys.
   - Merge them into `ZH` and `EN` via `Object.assign` in `dictionaries-zh.mjs` and `dictionaries-en.mjs` so runtime `ctx.locale.register(NS, { zh: ZH, en: EN })` and `dictionaries` key-parity checks keep a single namespace.
   - Allow `dictionaries-zh-intake.mjs` alongside `dictionaries-zh.mjs` in `tests/contracts/cockpit-client.spec.mjs`.
2. **Shared session-scoped intake state (`surfaces/intake-actions.mjs`)**:
   - Holds module-level reactive `intakeBySession` map (`{ status: 'idle' | 'importing' | 'ready' | 'error', result, errorCode, errorMessage }`), reset on `onStoreReset`.
   - Exports `importFolderForSession({ ctx, sessionId, workspace, inputActions })` shared by both the `conversation.input.left` `ImportFolderEntry` button and the `QuickstartDock` inline folder button:
     - Calls `uiWorkspace.pickDirectory()`. Cancel (`null`/`''`) is a quiet no-op.
     - Posts `{ workspace, sourcePath: picked }` to `POST /bizsim/intake/import`.
     - On `201`, stores the returned relative summary (`inboxRel`, `manifestRel`, `summary`, `warnings`, `sourceName`) and inserts a calm workspace-relative reference line containing `result.manifestRel` into the composer via `inputActions.insertText(...)` (falling back to `inputActions.setDraft(...)` when `insertText` is absent). Never embeds literal `runs/` in client source — uses `result.manifestRel` from the Host response verbatim.
     - On error (`dsh-default-workspace`, `scanned_pdf`, `all_scanned_pdf`, `no_readable_documents`, `file_limit_exceeded`, etc.), records `errorCode` so the concierge strip renders localized plain-language guidance (plus one-click workspace switch when `dsh-default-workspace`).
3. **Reactive Concierge Intake Strip (`surfaces/quickstart.mjs`)**:
   - Keeps exact export names (`QuickstartDock`, `resetQuickstartState`, `setOptionalRemote`) and strict 3-guard isolation (`Lead / default Lead preset`, `session.blank === true`, `no bound case`), plus dismissibility per session.
   - Detects composer state reactively from `props.input` / `props.useInput`:
     - When `cwd` is DSH's generic `default-workspace` (basename `default-workspace` under `deepseek-harness` or `view.failure?.code === 'dsh-default-workspace'`), offers a calm one-click recovery button calling `useDefaultBsimWorkspace(ctx)`.
     - Detects standalone Excel hints in `input.attachments` (checking filename `.xlsx`/`.xls`/`.csv` when `attachments` metadata is provided) or draft text (`.xlsx`/`.xls` mention) and renders a non-blocking gentle notice explaining Excel isn't a standalone BP.
     - When an `_inbox` import is active for this session, displays a compact summary chip (folder name, converted count, scanned-PDF warning if any, skipped count, clear button).
     - When user has attachments/inbox with empty draft -> shows "Document ready — send to get 2-3 decision angles".
     - When user typed text with no attachments/inbox -> shows "Idea only is fine — send and I'll ask 3 quick questions to structure it".
     - When empty (no draft, no attachments, no inbox) -> shows the two-mode format hint (`Word / PDF / PPT / MD / TXT` single file vs `Import folder` multi-file) plus the 3 calm secondary buttons (`No doc yet?` draft-only, `Try a sample plan` draft-only, `View sample brief` opening native `Cases` hub via `openCases`).
4. **Blank historical case viewer handoff (`surfaces/ambient.mjs` `CaseProgressDock`)**:
   - Inspects `session.blank` (from `props.session` or `props.useSessions`).
   - When `isBlank === true` and `isBizSimView(view, props)` holds (e.g., opened from `Cases` into `case-rich` read-only viewer), renders a calm compact read-only banner (`bsim-dock bsim-dock--readonly`) naming the case, offering `Open brief` (`sidebarRight.openTab`) and `+ Start new simulation` (`props.onNewSimulation` -> `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`), instead of rendering the active-run multi-step tracker.
   - Non-blank active runs keep the existing `CaseProgressDock` step tracker unchanged.
5. **Lead preset & `start` skill (`agent/orchestration`)**:
   - `presets/lead/preset.patch.yml`: update line 18 concisely (`进入实质推演或立项时调用 create_goal...；纯寒暄或产品问答先答复不建 goal`) — delta < 50 bytes, keeping `lead.patchBytes` well below 6200.
   - `presets/lead/skills/start/SKILL.md`: add Step 1a (`bsim ingest` for `.docx`/`.pdf`/`.pptx` attachments and `_inbox-*` workspace consumption), Step 1c (three green-light manager paths via plain-language `ask_user_question` cards — Path A doc-only, Path B idea-only with <= 3 questions + structured summary before `BP.md`, Path C doc+question), and update Step 6 (`bsim init --inbox <workspace>/runs/_inbox-<id>` when materials came through ingest, registering `input/materials/extracted/...` as case-relative `SRC-2..N`).

## Alternatives

1. **Custom `conversation.composer` overlay replacing DSH's `InputBar`**:
   - Rejected: duplicates DSH's drag-drop, attachment store, model/permission picker, and keyboard/accessibility behaviors and breaks forward compatibility with DSH upgrades.
2. **Embedded static sample What-If modal in the client bundle**:
   - Rejected: creates a shadow second copy of Decision Studio / What-If logic; opening native `Cases` / `DecisionView` guarantees one source of truth.

## Risks / Trade-offs

- **Existing tests expecting exact 4 buttons on `QuickstartDock` and exact slot list in `cockpit-client.spec.mjs`**:
  - `tests/contracts/cockpit-expert-onboarding.spec.mjs` and `tests/contracts/cockpit-client.spec.mjs` assert the old 3-pill `QuickstartDock` button count / slot list. We will update those assertions to test the new Executive Concierge intake strip, `bizsim-import-folder` slot, `hero.subtitle`, and `case-rich` blank viewer handoff while keeping every isolation & draft-only invariant strictly enforced.
- **DSH upstream small gaps (recorded honestly, never hacked)**:
  - `InputActions` does not expose `pickFiles()` -> copy clearly guides single-file drag-drop or `+ -> File`, while `Import folder` is a first-class native button.
  - Hero placeholder stays DSH's default -> `hero.subtitle` + `input.dock` carry the BizSim business framing cleanly.

## Migration Plan

none
