# Tasks

## 1. Bilingual dictionary split & client concierge surfaces (`cockpit/ui`)

- [x] 1.1 Write red-first client contract tests in `tests/contracts/cockpit-intake-concierge.spec.mjs` covering: `hero.subtitle` bilingual rendering, `ImportFolderEntry` (`pickDirectory` -> `POST /bizsim/intake/import` -> relative `manifestRel` insertion + error/default-workspace recovery), `QuickstartDock` reactive states (empty two-mode hint, doc-only cue, idea-only cue, Excel warning, `_inbox` summary, `default-workspace` recovery, draft-only actions, native `Cases` sample brief), `CaseProgressDock` blank historical viewer handoff banner, and dictionary split parity / <= 400-line ceiling.
- [x] 1.2 Split intake strings into `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs` & `dictionaries-en-intake.mjs` (merged in `dictionaries-zh.mjs` / `dictionaries-en.mjs`), implement `surfaces/intake-actions.mjs`, update `helpers.mjs`, `shell.mjs`, `surfaces/quickstart.mjs`, `surfaces/ambient.mjs`, `registration.mjs`, `src/client/README.md`, and run `pnpm build:client`.
- [x] 1.3 Update slot-list / CJK-allowlist / Quickstart assertions in `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-plugin-lifecycle.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, and `tests/contracts/README.md`.

## 2. Lead preset & `start` skill intake triage (`agent/orchestration`)

- [x] 2.1 Write red-first agent-plane assertions in `tests/contracts/cockpit-intake-concierge.spec.mjs` and update `tests/contracts/carrier-consistency.spec.mjs` verifying substantive-intake `create_goal` wording, `bsim ingest` + `bsim init --inbox` + `input/materials/` provenance, and three-path `ask_user_question` triage within resident byte ceilings.
- [x] 2.2 Update `packages/bizsim-pack/presets/lead/preset.patch.yml` and `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`.

## 3. Sighting & Live GUI Visual Verification

- [x] 3.1 Launched isolated dev GUI (`DSH_HOME=runtime/harness-home`, port 3132, never `~/.dsh` or 3080) and captured + visually inspected light 1280px, dark 1280px, and narrow 960px screenshots of both the blank historical `case-rich` read-only handoff banner and the clean blank Lead Executive Concierge intake strip + `资料文件夹` native composer entry (`runtime/screenshots/concierge-{light-1280,dark-1280,narrow-960}.png`), fixing hero centering, `text-wrap: balance`, and top-right dismiss alignment directly from visual sighting.
- [x] 3.2 Falsifier: verified red-first `tests/contracts/cockpit-intake-concierge.spec.mjs` failed before `surfaces/intake-actions.mjs` existed, and verified client slot count / CJK allowlist / carrier checks catch drift immediately.

## Delivery Record

- 外部行为: Delivered 100% DSH-native Executive Concierge guided intake UI (`hero.subtitle`, reactive `conversation.input.dock` intake strip with single-BP vs multi-file folder clarity, `conversation.input.left` native folder import calling `pickDirectory()` -> `POST /bizsim/intake/import` and inserting workspace-relative `manifestRel`, blank historical `case-rich` read-only handoff banner with `+ Start new simulation`, native `Cases` sample brief reuse) and Lead `start` skill / preset updates (substantive-intake `create_goal`, `bsim ingest` + `bsim init --inbox` + case-relative `input/materials/` `SRC-2..N`, three-path plain-language `ask_user_question` triage).
- 影响面: `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `checks/test/suite-census.json`, `tests/contracts/README.md`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-plugin-lifecycle.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`.
- 验收面: L1
- 证据等级: deterministic test, controlled observation
- 失败类: client bundle export drift, missing bilingual keys, CJK/hex/line-limit regressions, blank historical viewer hijack, broken folder-import path insertion, layout clipping/wrapping, preset byte-ceiling overflow, carrier CLI/skill drift
- 选层理由: Client contract + 66-plugin real DSH webApp Vitest + preset/carrier suites catch static/runtime contract drift deterministically, while live isolated-`DSH_HOME` Chrome screenshots catch real CSS flex/wrap/dark-mode regressions invisible to jsdom.
- 台阶: 3
- 实际跑了什么: `pnpm build:client`, `node --test tests/contracts/{cockpit-intake-concierge,cockpit-client,cockpit-expert-onboarding,client-modules,presets,carrier-consistency,doc-structure,cockpit-surface,dsh-plugin-lifecycle}.spec.mjs`, `pnpm test:client:whole`, live Chrome CDP screenshots (`runtime/screenshots/concierge-{light-1280,dark-1280,narrow-960}.png`), `pnpm openspec:check`, `pnpm verify:fast`.
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `runtime/screenshots/concierge-light-1280.png`, `runtime/screenshots/concierge-dark-1280.png`, `runtime/screenshots/concierge-narrow-960.png`
- 先红检查: Before implementation, `node --test tests/contracts/cockpit-intake-concierge.spec.mjs` failed (`ERR_MODULE_NOT_FOUND` on `surfaces/intake-actions.mjs`); after implementation + visual polish, all 135 contract tests + 66-plugin `dsh-whole-client.vitest.ts` pass cleanly.
- 未执行的检查: `pnpm export-dist`, `pnpm test:mutants --record-baseline`, and full `pnpm verify --strict-warnings` run in the final settlement step immediately following archive commit.

## Deviation Register

- none: Kept 100% DSH-native `InputBar` / `ComposerAttachments` / `uiWorkspace.pickDirectory()` / `ui-user-questions` / `Cases` surfaces without modifying `vendor/dsh/`.
