---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1105: syncSettingsLocale rebuilds from current.persisted and wipes unsaved user settings draft

## 症状

When a user has unsaved edits in `current.settings` (`pace: "slow"`, `evidence: "internal_data"`, `output: "board_memo"`) and locale sync fires, `syncSettingsLocale` immediately overwrites `current.settings` back to `current.persisted` and posts the stale persisted values.

## 根因

`packages/bizsim-pack/src/client/contract/settings.ts` (`syncSettingsLocale`, `saveSettings`) constructs `next` from `current.persisted` instead of `current.settings` (or patching only `locale`) and synchronously overwrites `current.settings = next`. Boundary: background locale persistence still writes `{ locale: want }` without losing unsaved drafts.

## 复现

Load `{ pace: "auto", locale: "zh" }`, call `updateSettings` with `pace: "slow", evidence: "internal_data", output: "board_memo"`, then `syncSettingsLocale("/test/ws", "en")`:
- `{ beforeLocale: "slow", afterLocaleSync: "auto", afterLocaleSettled: "auto", postPace: "auto" }`.

## 本该红的检查

`cockpit-settings-client.spec.ts` 未覆盖存在未保存草稿时触发 `syncSettingsLocale` 的场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.ts` :: `preserves unsaved draft fields when syncSettingsLocale runs`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/settings.ts` (`syncSettingsLocale`, `saveSettings`)
- 来源：Round 7 Hunter #4。
