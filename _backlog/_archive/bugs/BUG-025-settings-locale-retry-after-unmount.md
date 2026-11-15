---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Locale retry timer cleared at listener zero; timer and sync check listeners; unmount test, pnpm test 1094 pass
---

# BUG-025: 设置消费者卸载后 locale 重试仍会写 workspace 文件

## 症状

locale 写入失败会安排一个有界重试（500ms/1000ms）。如果用户在重试触发前离开设置
入口/页面/会话（组件卸载，listener 归零），timer 仍留在 per-workspace cache 上；到点
后 `syncSettingsLocale` 仍会 POST 一次，向用户已经离开的 workspace 写 settings 文件。

这是「关掉页面后后台还在写」的生命周期 bug：不是数据损坏，但违反了「设置页只对
当前打开的 workspace 生效」的直觉，也会在另一个会话/项目上留下一次意外写入。

## 根因

- [`subscribeSettings`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L128)
  的 cleanup 在 listeners 归零时只 `clearReadRetry(current)`，没有
  `clearLocaleRetry(current)`，也没有清 `localeRetryCount/localeWanted`。
- [`scheduleLocaleRetry`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L236)
  的 timer 只检查 `localeWanted`，不检查 `listeners.length`；
  `syncSettingsLocale` 也没有检查 listener 是否还存在。

## 复现

在 `tests/contracts/cockpit-settings-client.test.mjs` 的 hook harness：

1. GET 返回 `locale: null`；第一次 POST 500，后续本可成功；
2. 挂载设置入口 → 第一次 locale POST 失败，安排 500ms timer；
3. `runtime.dispose()` 卸载组件（listener 归零）；
4. 等 650ms：修复前会再发一次 POST（`posts.length` 从 1 变 2）。

测试名：`an unmounted settings consumer does not retry a locale write`；当前失败。

## 修好判据

- `subscribeSettings` 的 listener 归零 cleanup 清理 locale timer、重试计数和
  `localeWanted`（或至少清 timer/计数），不再安排新写入。
- timer 触发前检查 `listeners.length > 0`；卸载后不发送 POST。
- 测试：上述 unmount 用例变绿；已挂载时的失败重试（`a failed locale write...`）
  仍绿；持续失败有界。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: direct` — the listener-zero cleanup clears the locale retry timer/count and
`localeWanted`; the timer also checks `listeners.length`. Test:
`an unmounted settings consumer does not retry a locale write`. Targeted 15
pass; full suite/verify named in closeout. 来源：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
X2。owner：`cockpit`（settings store）。
