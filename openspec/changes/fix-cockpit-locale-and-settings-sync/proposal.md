# Proposal: fix-cockpit-locale-and-settings-sync

## Why

Round 2 DSH `0.2.2-rc.5` exploratory QA uncovered three P1 defects in cockpit locale handoff and workspace run-settings persistence (`BUG-618`, `BUG-619`, `BUG-620`):
1. `settingsLocalePatch` mapped all 6 new DSH 0.2.2 built-in locales (`ja`, `es`, `fr`, `de`, `ru`, `pt`) to `'zh'` even though DSH falls them back to `'en'`, silently corrupting `_run-settings.json` to Chinese while rendering English UI.
2. Cold-cache `/pace` and `SettingsEntry.choosePace` omitted `pace_text: ''` (leaving stale custom `pace_text` on disk after host merge), and `/pace` silently resolved `null` on HTTP 500.
3. `settingsEntryLabel` and `heroPaceLabel` misreported `error === 'no-workspace'` as `settings.entryUnread` instead of the clean bare `settings.entry` label.

## 可观察断言

- 入口: DSH 0.2.2 Web UI 语言切换（`ja`/`es`/`fr`/`de`/`ru`/`pt`）、`/pace` 斜杠命令、`SettingsEntry` 与 `HeroOptionsEntry` 设置标签。
- 看到: 非中文语言落盘 `locale: "en"` 与英文 UI 一致；冷缓存切换节奏清空旧 `pace_text` 且 HTTP 500 显式报错；无工作区时显示干净「设置」而非「设置 · 未读取」。
- 反例: 回退 `settings-sync.mjs` / `enhancements.mjs` / `surfaces/settings.mjs` 对应行后，`tests/contracts/cockpit-settings-client.spec.mjs` 对应回归用例必须变红。

## What Changes

- Normalize `settingsLocalePatch` so only `zh` / `zh-*` (and empty/missing) map to `'zh'`, while `'en'`, `en-*`, and DSH 0.2.2 non-Chinese locales map to `'en'`.
- Send `pace_text: ''` in cold-cache `/pace` and `SettingsEntry.choosePace` and reject `/pace` when `saveSettingsDraft` returns `null`.
- Treat `error === 'no-workspace'` and `unavailable` as clean bare `settings.entry` in `settingsEntryLabel` and `heroPaceLabel`.
- 明确不做：不新增除 `zh`/`en` 外的交付报告语言，不改后端 `writeRunSettings` 持久化格式，不触碰 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`
- Compatibility: backward-compatible with `_run-settings.json` v1 and DSH 0.2.2 8-locale catalog
- Acceptance: `tests/contracts/cockpit-settings-client.spec.mjs` 38/38 green + `pnpm backlog:prove-red` RED→GREEN on `BUG-618`, `BUG-619`, `BUG-620`

## Decomposition

- source_issue: `BUG-618-dsh-022-locales-corrupt-run-settings-to-zh`
- change_count: 1
- this_change: none
- carried_issues: `BUG-619-pace-quick-switch-clobbers-run-settings-on-cold-cache`, `BUG-620-settings-labels-misreport-no-workspace-as-unread-error`
- why_this_many: one contract family (`cockpit/projection::Run settings validate, serialize, persist per workspace, and resolve to posture`) covering locale handoff, quick-switch persistence, and truthful entry labels
- not_split_because: all three bugs share one client run-settings store and one contract test suite (`cockpit-settings-client.spec.mjs`)
- landing_order: 1 of 4 Round 2 bug-fix clusters

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`
- seam: ui
- bounded question: keep client run-settings locale mapping, cold-cache `/pace` writes, and missing-workspace labels faithful to DSH 0.2.2 and `_run-settings.json`
- adjacent contracts: `cockpit/ui::Every cockpit string is bilingual and key-complete`
- evidence seam: `tests/contracts/cockpit-settings-client.spec.mjs` + `pnpm backlog:prove-red`
- not in scope: Cases viewer lifecycle, live process/studio reactivity, dock CSS geometry
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: `tests/contracts/cockpit-settings-client.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-settings-client.spec.mjs`
