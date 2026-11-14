---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: localeWanted + timer guard; in-flight locale change re-syncs newest; new hook test, pnpm test 1084 pass, verify:fast PASS
---

# BUG-018: locale 写失败的重试在界面切换语言后用旧 locale 覆盖

## 症状

locale 写入失败会安排一个有界重试（500ms/1000ms）。如果在这段等待里界面语言从
`en` 切到 `zh`，而 **新的 zh 写入也失败**，旧 `en` 重试仍然挂在同一个 cache 上：

1. 首次 `en` 写入失败 → 500ms 后重试 `en`；
2. 用户切到 `zh`；`syncSettingsLocale('zh')` 发起写入，也失败；
3. `scheduleLocaleRetry('zh')` 看到旧 timer 已存在，直接返回；
4. 旧的 `en` timer 先到，写入 `en`（若成功），文件 locale 变成 `en`；
5. UI 是 `zh`，H0 却拿到 `en`。

这是「两次连续失败 + 中途切 locale」的窄场景；单次失败、成功切换都正确。
但它违反「the interface locale the client last observed」，且重试没有带版本。

## 根因

- [`scheduleLocaleRetry`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L236)
  的 timer 捕获了旧 `locale`，只检查 `localeRetryTimer` 是否存在，不检查当前想要的
  locale 是否已经变化。
- `syncSettingsLocale` 在新 locale 发起时没有清掉旧 timer，也没有记录
  `localeWanted`；新写入失败后没有机会替换旧 timer。

## 复现

在 `tests/contracts/cockpit-settings-client.test.mjs` 的 hook harness 中：

1. GET 返回 `settings.locale: null`；POST 前两次失败，之后成功；
2. 挂载 en 入口 → 第一次 en POST 失败，500ms timer；
3. 立刻挂载 zh 设置页 → zh POST 也失败；
4. 等 600ms → 旧 en timer 触发，第三次 POST 写成 en。

修复前最后一次成功 POST 的 locale 是 `en`（UI 是 zh）；修复后应为 `zh`。

## 修好判据

- `syncSettingsLocale` 记录 `localeWanted`；locale 变化时清掉旧 timer/计数，再由新
  locale 安排重试。
- 重试 timer 触发前检查 `localeWanted` 仍等于捕获值；否则丢弃。
- 测试：上述「en 失败 → 切 zh → zh 失败 → 等待」场景，最终文件/最后成功 POST 为
  `zh`；单次失败重试、成功切换、持续失败有界不变。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: direct` — `syncSettingsLocale` records `localeWanted`, clears an older
timer when the locale changes, and a timer only fires when its locale is still
current. Test: `tests/contracts/cockpit-settings-client.test.mjs` :: a stale
locale retry does not overwrite a newer locale. Targeted 11 pass; full
suite/verify named in closeout. 来源：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
X2。owner：`cockpit`（settings store）。
