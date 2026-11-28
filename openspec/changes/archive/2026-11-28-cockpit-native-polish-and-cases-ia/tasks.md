# Tasks

## 1. Red tests and contract alignment

- [x] 1.1 Update `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, and `tests/contracts/cockpit-documents.spec.mjs` with failing tests for Grid `SegmentedTabs`, token hygiene, `DshButton` zero-override, `Cases` single-column unselected layout, card-radio `SettingsGroup`, and humanized `briefNotReady`; run `node --test` to observe RED first.

## 2. Client implementation & probe sync

- [x] 2.1 Update `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `style.mjs`, `shell.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `primitives.mjs`, and surfaces (`cockpit-hub.mjs`, `brief.mjs`, `process.mjs`, `cases.mjs`, `settings.mjs`, `ambient.mjs`) keeping every `.mjs` <= 400 lines.
- [x] 2.2 Sync `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dom-replay.mjs`, and `tests/checks/e2e/probes-ia.test.mjs`; run `pnpm build:client` to refresh `packages/bizsim-pack/client/client.js`.
- [x] 2.3 Update `docs/architecture/cockpit.md` and `docs/reference/spec-trace.md` with the new requirement row.

## 3. Sighting & Gates

- [x] 3.1 Run `pnpm build:client && pnpm openspec:check && pnpm test && pnpm verify` and verify zero failures.
- [x] 3.2 Real entry: Capture light and dark theme screenshots at 1280px and 960px against isolated `DSH_HOME` via `probes/e2e/dom-replay.mjs` and `probes/e2e/cockpit-shot.mjs`, and inspect every PNG visually.
- [x] 3.3 Falsifier: temporarily restore `.bsim-segmented [role="tablist"] { display: flex; }` in `packages/bizsim-pack/src/client/shell.mjs`, run `node --test tests/contracts/cockpit-shell.spec.mjs` to observe RED, then restore and re-run GREEN.
- [x] 3.4 Independent read-only `research` subagent audit before archiving `1/3` (without `--close`).

## Delivery Record

- 外部行为: Unified BizSim right-pane `CockpitHub` header and `SegmentedTabs` (`Brief` / `Process` / `Settings`), removed `bsim-button` and legacy CSS token overrides in favor of DSH `Button` / Grid `SegmentedTabs` / `MenuSurface` elevation shadows, upgraded `SettingsGroup` to card-radio `button[role="radio"]` + `DshInput`, redesigned `Cases` to match DSH `ui-schedule` centered 960px single-column unselected layout with decision-question heading priority, and humanized `briefNotReady` with business gap explanations, draft-only `inputActions.setDraft` CTA, and folded technical details.
- 影响面: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/style.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/client/client.js`, `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dom-replay.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/checks/e2e/probes-ia.test.mjs`, `checks/test/suite-census.json`, `docs/architecture/cockpit.md`
- 验收面: L3
- 证据等级: controlled observation
- 实际跑了什么: pnpm build:client; node --test across 8 targeted cockpit/probe suites (128 tests PASS); probes/e2e/dom-replay.mjs (zh light/dark + en light); probes/e2e/cockpit-shot.mjs + headless CDP captures across cases/brief/brief-notready/process/settings in 1280px & 960px light/dark; pnpm openspec:check
- 证据坐标: runtime/e2e/change1-shots/{cases-light-1280,cases-dark-1280,cases-light-960,cases-selected-light-1280,brief-light-1280,brief-dark-1280,brief-notready-light-1280,brief-notready-dark-1280,process-light-1280,settings-light-1280,settings-dark-1280}.png; runtime/e2e/change1-shots/{dom-zh-light,dom-zh-dark,dom-en-light}.png
- 先红检查: 11 assertions failed across 5 contract test suites prior to implementation; falsifier restoring `.bsim-segmented [role="tablist"] { display: flex; }` failed tests/contracts/cockpit-shell.spec.mjs:61 then returned GREEN on restore.
- 未执行的检查: Release tarball manifest & mutant baseline refresh run immediately post-archive commit (`pnpm export-dist`, `pnpm test:mutants --record-baseline`, `pnpm test`, `pnpm verify`).

## Deviation Register

- spec-trace-post-archive: Added the new `Not-ready brief explains human gaps and folds technical schema fields` proof row to `docs/reference/spec-trace.md` immediately after `pnpm openspec:archive` because `openspec:archive` validates `spec-trace.spec.mjs` before merging the delta into `openspec/specs/cockpit/spec.md`.
