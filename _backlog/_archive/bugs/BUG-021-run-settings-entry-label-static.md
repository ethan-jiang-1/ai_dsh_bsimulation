---
status: 已修
opened: 2026-11-12
severity: P2
fix: run-settings-entry-pace
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Formatter covers five paces in zh/en and every no-claim state; real-bundle two-component mount shows 设置 · 自动 -> 设置 · 快 after a save; browser screenshot not taken (recorded).
---

# BUG-021: 设置入口按钮不反映当前档位（B3 未落地）

## 症状

输入框旁的设置入口始终显示固定的「设置 / Settings」。归档卡
[`2026-11-12-run-settings`](../_archive/issues/2026-11-12-run-settings.md) 的 B3 要求：

> 改一个值后按钮文案跟着变（`设置 · 快`）；H0 使用新值。

现在用户在设置页把档位改成「快」并保存后，按钮仍是「设置」；页内状态与入口之间
没有任何数据流。现有 zh 截图（2026-11-12）
`runtime/reports/ux/settings-live-zh.png` 也显示默认「设置」，但归档证据没有拍
「改值后的入口」这一张，所以 B3 一直处于「验收写了、证据没跑」的状态。

这不是 H0 消费失败（设置文件仍会被读）；问题是入口不能反映当前档位，用户无法在
开始前一眼确认「这次按什么档位跑」，B3 的可见承诺没有落地。

## 根因

- [`60-registration.js:154`](../../packages/bizsim-pack/src/client/parts/60-registration.js#L154)
  的槽位 `label` 直接返回 `t('settings.entry')`：
  `label: function () { return t('settings.entry'); }`；同一个注册块在
  [`60-registration.js:159`](../../packages/bizsim-pack/src/client/parts/60-registration.js#L159)
  又把 `label: t('settings.entry')` 传给 `SettingsEntry`。
- [`54-surfaces-settings.js:150`](../../packages/bizsim-pack/src/client/parts/54-surfaces-settings.js#L150)
  的 `SettingsEntry` 只是渲染传入的 `props.label`，不读 `_run-settings.json`，
  也不订阅 `SettingsTab` 的 `view.settings`。
- `SettingsTab` 在 [`54-surfaces-settings.js:71`](../../packages/bizsim-pack/src/client/parts/54-surfaces-settings.js#L71)
  自己 fetch 设置，但这份 state 只存在页面组件内，没有共享 store、事件或 slot
  刷新通道；入口没有任何「当前 pace」的来源。
- 字典里只有 `settings.entry`（`设置` / `Settings`），没有 `设置 · <label>` 的格式化
  key 或函数。

## 复现

静态数据流已经足够证明没有消费者：

```sh
grep -n "settings.entry\|SettingsEntry" \
  packages/bizsim-pack/src/client/parts/60-registration.js \
  packages/bizsim-pack/src/client/parts/54-surfaces-settings.js
grep -n "settings.entry" \
  packages/bizsim-pack/src/client/parts/10-dictionaries-zh.js \
  packages/bizsim-pack/src/client/parts/11-dictionaries-en.js
```

真页面复现（下次 live 轮）：

1. dev GUI 打开「设置」，把档位从「自动」改为「快」，等「已保存」。
2. 看输入框旁的按钮：仍是「设置」，不是「设置 · 快」。
3. 关闭再打开设置页，文件仍是 `pace: fast`；说明保存成功，只是入口文案没读它。

## 修好判据

- 入口按钮从当前 workspace 的 `_run-settings.json`（或同一份共享状态）派生
  `设置 · <当前档位>`；档位改变并保存后，按钮在不刷新页面的情况下更新。
  默认值是否显示「设置 · 自动」还是「设置」按归档卡 B3 的文案定，不能两种都算。
- zh / en 同一套 key；中文 `设置 · 快`，英文 `Settings · Fast`；无硬编码 CJK。
- 失败/读取中/无 workspace 时有确定文案，不把旧档位当成新档位。
- keyless：label 格式化函数覆盖 auto/fast/medium/slow/custom 与 zh/en；
  真页面：改值后的入口截图一张（zh 或 en 各一张更好）。
- H0 仍从同一文件读值；入口显示不得改变 H0 的消费结果。
- `pnpm test`、`pnpm verify:fast` 绿。

## 修复关联

`fix: run-settings-entry-pace`（已归档，2026-11-13；review: agent）。修复：
入口按钮从共享 run-settings 缓存渲染 `设置 · <档位>`（`Settings · <档位>`），
默认 `设置 · 自动`，设置页保存后即时更新；读取中/读取失败/保存失败/无工作区
显示确定性回落，不声称档位。证据：`settingsEntryLabel` 覆盖五档 × zh/en 与
各回落态的纯函数测试 + 真实 bundle 双组件挂载（`设置 · 自动` → 保存 →
`设置 · 快`）；真页面截图未拍摄（交付记录已注明）。来源卡：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
R1-H7。
