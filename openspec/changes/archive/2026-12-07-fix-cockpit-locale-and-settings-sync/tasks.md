# Tasks

## 1. Locale & Run Settings Sync (`BUG-618`, `BUG-619`, `BUG-620`)

- [x] 1.1 Add red tests first in `tests/contracts/cockpit-settings-client.spec.mjs` and verify 3/3 FAIL before fix.
- [x] 1.2 Fix `settingsLocalePatch`, cold-cache `/pace` & `SettingsEntry.choosePace`, and `no-workspace` labels in `settings-sync.mjs`, `enhancements.mjs`, and `surfaces/settings.mjs`, then rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Update `checks/test/suite-census.json` via `pnpm test:census`.

## 2. Sighting

- [x] 2.1 Real entry: DSH 0.2.2 locale switch (`ja`/`es`/`fr`/`de`/`ru`/`pt`), `/pace` slash command, and `SettingsEntry`/`HeroOptionsEntry` without workspace.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` reverts each bug's minimal hunk and proves the regression goes RED then GREEN.

## Delivery Record

- 外部行为: DSH 0.2.2 6 种新增非中文语言落盘 `locale: "en"`；冷缓存切节奏清空旧 `pace_text` 且 `/pace` HTTP 500 显式报错；无工作区时显示干净「设置」标签。
- 影响面: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-settings-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: persistence / client UI label truthfulness
- 选层理由: `tests/contracts/cockpit-settings-client.spec.mjs` exercises the real client settings store, `mountEnhancements`, and `SettingsEntry`/`heroPaceLabel` deterministically without live Chrome (`R-046`).
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-settings-client.spec.mjs`, `pnpm backlog:prove-red` for `BUG-618..620`
- 证据坐标: `tests/contracts/cockpit-settings-client.spec.mjs` (38/38 pass)
- 先红检查: `BUG-618`, `BUG-619`, `BUG-620` all failed RED before implementation and pass `backlog:prove-red`
- 未执行的检查: none

## Deviation Register

- none: all three bugs fixed strictly within existing run-settings contract
