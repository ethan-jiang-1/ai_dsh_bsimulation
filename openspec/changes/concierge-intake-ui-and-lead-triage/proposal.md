# Proposal: concierge-intake-ui-and-lead-triage

## Why

With Change 1 (`intake-ingest-and-convert`) providing safe zero-dependency Word/PDF/PPT/directory ingestion into `<workspace>/runs/_inbox-<id>/`, atomic `bsim init --inbox` freezing into `input/materials/`, and authenticated `POST /bizsim/intake/import`, two user-facing gaps remain before business managers experience a calm, painless executive concierge flow:

1. **Blank Lead sessions do not clearly convey single-BP vs multi-file folder intake or connect DSH's native folder picker to `/bizsim/intake/import`**: The current `QuickstartDock` hides as soon as text is typed, offers empty-chat scenario pills without explaining the closed standalone format set (`Word / PDF / PPT / MD / TXT`, excluding standalone Excel) or multi-file folder import, lacks a calm manager subtitle on the hero mark, and lets historical blank read-only case viewers (`case-rich`) overwrite the blank experience with an active-run `CaseProgressDock`.
2. **Lead turn-1 behavior and `start` skill do not yet use `bsim ingest` / `bsim init --inbox` or triage the three manager entry paths**: `presets/lead/preset.patch.yml` unconditionally creates a durable goal on turn 1 even for non-case greetings, and `presets/lead/skills/start/SKILL.md` does not yet instruct Lead to convert binary Word/PDF/PPT attachments via `bsim ingest`, freeze staged `_inbox-*` folders via `bsim init --inbox` with case-relative `input/materials/...` `SRC-2..N` provenance, or triage doc-only / idea-only / doc+question paths via plain-language DSH native `ask_user_question` cards.

## 可观察断言

- 入口: DSH Web blank Lead session (`conversation.hero.brand.mark`, `conversation.input.dock`, `conversation.input.left`), historical blank case viewer (`CaseProgressDock`), and Lead `start` skill (`presets/lead/preset.patch.yml` + `presets/lead/skills/start/SKILL.md`)
- 看到: Blank Lead sessions keep DSH's native `InputBar` / `ComposerAttachments` / model bar untouched, add a bilingual manager subtitle on the hero mark, show a zero-jargon Executive Concierge intake strip distinguishing single BP (`Word / PDF / PPT / MD / TXT`) from multi-file folder (`导入资料文件夹` via `uiWorkspace.pickDirectory()` -> `POST /bizsim/intake/import` inserting workspace-relative `manifestRel` + summary), surface gentle reactive cues (doc-only, idea-only, standalone Excel, scanned PDF, `default-workspace` recovery) and draft-only/native-Cases shortcuts, turn blank historical case viewers into a clean read-only handoff banner with "+ Start new simulation", and wire Lead to ingest binary attachments, freeze `--inbox`, and triage all three intake paths through DSH native `ask_user_question` cards.
- 反例: Pass a non-Lead preset or historical blank viewer to the intake/ambient docks, or introduce a CJK literal outside `dictionaries-zh*.mjs` or a non-existent CLI command in `start/SKILL.md`; client contract and carrier-consistency suites must go red.

## What Changes

- **Client (`cockpit/ui`)**:
  - Split bilingual intake strings into `dictionaries-zh-intake.mjs` and `dictionaries-en-intake.mjs` (keeping every client `.mjs` file <= 400 lines, registered in `src/client/README.md`, 1:1 `zh`/`en` parity, zero hex colors, zero literal `runs/`).
  - Extend `conversation.hero.brand.mark` (`BizSimHeroMark`) with a calm bilingual manager subtitle (`hero.subtitle`).
  - Register a native `conversation.input.left` action (`bizsim-import-folder`) invoking DSH `ctx.uiWorkspace.pickDirectory()` -> `POST /bizsim/intake/import` -> inserting workspace-relative `manifestRel` into the native composer via `inputActions` and updating session-scoped intake summary state.
  - Evolve `conversation.input.dock` (`QuickstartDock`) into the Executive Concierge intake strip: zero-jargon single-BP vs multi-file folder framing, reactive cues (imported `_inbox` summary with converted/scanned/skipped counts, standalone Excel warning, doc-only cue, idea-only cue, `default-workspace` one-click recovery via `useDefaultBsimWorkspace`), and 3 calm actions (draft-only "No doc yet?", draft-only "Try a sample plan", and "View sample brief" opening native `Cases` hub / `DecisionView` with zero shadow What-If).
  - Fix blank read-only historical case viewer (`CaseProgressDock`): when `session.blank === true` and a bound case is present, render a read-only handoff banner with `Open brief` and `+ Start new simulation` (`uiWorkspace.startSession(..., { agentPreset: 'lead' })`) instead of active-run progress steps.
  - Rebuild `packages/bizsim-pack/client/client.js` (`pnpm build:client`) preserving exact `{ apply, inject }` exports and clean `dispose()`.
- **Agent Plane (`agent/orchestration`)**:
  - Refine `presets/lead/preset.patch.yml` to trigger `create_goal` when substantive business intake or framing begins (not on pure greeting/Q&A), staying comfortably within byte ceilings (`<= 6200` lead / `<= 16500` total / `<= 2200` catalog).
  - Update `presets/lead/skills/start/SKILL.md` to run `bsim ingest` on binary `.docx`/`.pdf`/`.pptx` attachments, read staged `_inbox-*` inside the workspace, freeze via `bsim init --inbox` with case-relative `input/materials/extracted/...` registered as `SRC-2..N`, and handle the three green-light intake paths (doc-only, idea-only, doc+question) via plain-language DSH native `ask_user_question` cards.
- 明确不做：No `vendor/dsh/` edits, no custom composer `<textarea>` or browser upload microservice, no shadow What-If modal, no worker preset tool changes.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: Upgrade blank Lead intake dock, hero subtitle, native folder-import composer action, and blank historical viewer handoff banner while preserving DSH native `InputBar`, bilingual key parity, and <= 400-line client modules.
- `agent/orchestration`: Scope `create_goal` to substantive intake/framing start and update `start` skill to run `bsim ingest` / `bsim init --inbox` and triage doc-only / idea-only / ready paths via native `ask_user_question` cards.

## Impact

- Owner files: `packages/bizsim-pack/src/client/` (`dictionaries-zh-intake.mjs`, `dictionaries-en-intake.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `helpers.mjs`, `shell.mjs`, `surfaces/intake-actions.mjs`, `surfaces/quickstart.mjs`, `surfaces/ambient.mjs`, `registration.mjs`, `README.md`), `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `tests/contracts/`.
- Compatibility: Strictly preserves existing client exports (`{ apply, inject }`), `QuickstartDock` / `CaseProgressDock` export names, `bsim init --bp` compatibility, and all existing `T-009` / `carrier-consistency` / `presets` contracts.
- Acceptance: `pnpm openspec:check`, `pnpm test`, `pnpm verify --strict-warnings` (including `pack-install`), isolated `DSH_HOME` dark/light/narrow (960px) live GUI screenshots inspected directly, independent review, and final pack settlement (`pnpm export-dist && pnpm test:mutants --record-baseline`).

## Decomposition

- source_issue: `2026-12-04-executive-concierge-guided-intake`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 (`intake-ingest-and-convert`, archived) established the deterministic ingest/convert/freeze backend; Change 2 layers the DSH-native UI slots and Lead intake triage cleanly on top within <= 2 capabilities and <= 4 modified requirements.
- not_split_because: Client folder-import UI, hero/concierge intake strip, `case-rich` handoff fix, and Lead `start` skill triage form one user-facing guided-intake experience validated together in the live GUI.
- landing_order: `intake-ingest-and-convert` (archived) -> `concierge-intake-ui-and-lead-triage`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/` & `packages/bizsim-pack/presets/lead/`
- seam: ui
- bounded question: How do BizSim's DSH-native client slots and Lead `start` skill deliver a zero-jargon executive concierge intake experience (single BP vs multi-file folder import, reactive cues, `case-rich` handoff, and 3-path native `ask_user_question` triage) with zero reinvented UI wheels and zero `vendor/dsh/` edits?
- adjacent contracts: `cockpit/projection` (`POST /bizsim/intake/import`, `POST /bizsim/workspace/default`), `run/lifecycle` (`bsim ingest`, `bsim init --inbox`), `platform/distribution` (`pnpm build:client`, `pnpm export-dist`).
- evidence seam: Client module & contract unit suites (`cockpit-client`, `cockpit-expert-onboarding`, `client-modules`, `presets`, `carrier-consistency`) plus live isolated-`DSH_HOME` GUI screenshots (dark, light, narrow 960px).
- not in scope: `vendor/dsh/` host source changes, OCR engine integration, worker preset tool changes.
- triggered policies: `CHARTER.md`, `docs/architecture/cockpit-copy.md`, `docs/engineering/dev-environment.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/concierge-intake-ui-and-lead-triage/`
- discovery entry: Blank Lead session in DSH Web GUI + `presets/lead/skills/start/SKILL.md`
- earliest capture layer: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/presets.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`
