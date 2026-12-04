# Tasks

## 1. Fix composer, intake, settings-entry, and hero/quickstart cluster

- [x] 1.1 Write 7 failing red tests covering `BUG-448`, `BUG-433`, `BUG-434`, `BUG-460`, `BUG-470`, `BUG-471`, and `BUG-472` across `tests/contracts/cockpit-{intake-concierge,shell,settings-client}.spec.mjs`
- [x] 1.2 Implement client module fixes across `helpers.mjs`, `registration.mjs`, `shell.mjs`, `settings.mjs`, `enhancements.mjs`, and `surfaces/{quickstart,intake-actions,settings}.mjs`
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js`, run contract tests, whole-client Vitest (`dsh-whole-client.vitest.ts`), headless Chrome `dom-replay`, `test:census`, and `verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: whole-client DSH assembly (`tests/contracts/dsh-whole-client.vitest.ts`), Chrome DOM replay (`probes/e2e/dom-replay.mjs`), and 138/138 cockpit contract assertions
- [x] 2.2 Falsifier: each of the 7 regression tests fails red when its fix is reverted (`pnpm backlog:prove-red` RED -> GREEN on all 7 cards)

## Delivery Record

- 外部行为: Non-Lead blank sessions hide `hero.subtitle` while keeping `dsh-default-workspace` switch alert; 390px composer wraps cleanly and flips `.bsim-pace-menu`; `SettingsEntry` never displays unpersisted empty `custom`; `/pace` honors `session.cwd` and blocks `default-workspace`; folder intake blocks empty workspace pickers and never wipes user drafts on `insertText === false`.
- 影响面: `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: browser / slot composition / CSS layout / settings persistence / slash-command contract
- 选层理由: Source ES contract suites (`cockpit-*.spec.mjs`) catch each bug unit-deterministically, while rebuilt `client.js` is verified end-to-end by `dsh-whole-client.vitest.ts` and real Chrome `dom-replay.mjs`.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-{intake-concierge,shell,settings-client,expert-onboarding,async-interleaving,client,surface}.spec.mjs` (`138/138` pass), `pnpm test:client:whole` (`1/1` pass), `pnpm test:page` (`ok: true`), `pnpm test:census`, `pnpm verify:fast` (`PASS`, 21 gates)
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BizSimHeroMark hides Lead subtitle|importFolderForSession rejects empty workspace|importFolderForSession preserves composer draft|narrow composer toolbar wraps|SettingsEntry pace menu flips|settingsEntryLabel falls back to persisted|slash /pace command honors" tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-shell.spec.mjs tests/contracts/cockpit-settings-client.spec.mjs` -> `7/7 fail`
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to batch settlement

## Deviation Register

- none: scoped to composer/hero/quickstart/settings/intake UI cluster (`BUG-448, 433, 434, 460, 470, 471, 472`)
