---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Bounded locale retry existed, but the card's 'failure visible' criterion was not implemented. Added an independent localeError (set on failure, cleared on a successful write), a specific settings-page note, and the entry label Settings · Language not recorded / 设置 · 语言未记录; hook test proves visible failure then recovery. pnpm test 1086 pass, test:coverage PASS (87 files), verify 17 gates PASS.
---

# Bug: locale 写入持续失败后 UI 没有可读的「语言未记录」状态

> 回归来源：
> [`2026-11-12-settings-locale-write-failure-not-retried`](2026-11-12-settings-locale-write-failure-not-retried.md)
> 的验收「失败可见：入口或设置页给一个可读的「语言未记录」状态，而不是只有通用失败」
> 没有被实现。该卡已归档为 `fix: settings-store-lifecycle`，但只做了有界重试。

## 症状

英文界面下 locale POST 持续失败（500/网络错误），客户端会做有界重试；重试耗尽后：

- 设置文件里没有 `locale`；
- 设置页只显示通用的一行「保存失败 / Save failed」；
- 入口按钮显示裸的「设置 / Settings」（不声称档位）；
- 用户看不到「界面语言没有记录，H0 会按 zh 回退」这条关键事实。

走到 H0 时，`bsim init` 读不到 `locale`，回退 `zh` 并只在 stderr 写一条 warning；
用户已经以为界面语言会跟随。

## 根因

- [`31-settings-store.js`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js)
  的 `syncSettingsLocale` 在失败时只依赖 `saveSettings` 的通用 `saveError`，
  没有独立的 locale 失败状态；`localeRetryCount`/`localeRetryTimer` 只服务重试。
- `SettingsTab` 的失败文案是全局 `settings.saveFailed`，分不清「档位保存失败」和
  「界面语言没有写进文件」。
- `settingsEntryLabel` 只在 `saveError` 时退回裸入口，没有「语言未记录」文案。

## 复现

用 `tests/contracts/cockpit-settings-client.test.mjs` 的 hook harness 挂载入口/设置页，
让 GET 成功（`locale: null`）、POST 持续 500：

```js
globalThis.fetch = ... // POST -> 500
const entry = b.entry.component(sessionProps({ locale: () => 'en' }));
const tree = await settleAll(...);
// 入口文本 = "Settings"（裸），设置页只有 "Save failed"；没有任何 "language not recorded"
```

真实页面等价路径：en 界面 + 断网/路由 500，打开设置页和入口。

## 修好判据

- locale 同步失败时，store 记录一个独立的 `localeError`（目标 locale 或 true），
  成功写回后清除；它不依赖通用的 `saveError`。
- 设置页在 `localeError` 时显示可读文案（zh：「界面语言没有写入设置文件；H0 会按
  zh 回退」；en 对应英文），不是只有「保存失败」。
- 入口按钮在 `localeError` 时显示 `设置 · 语言未记录` / `Settings · Language not
  recorded`，不冒充档位；locale 成功写回后恢复 `设置 · <档位>`。
- zh / en 字典键成对，无硬编码 CJK；现有重试/串行/入口标签测试不回归。
- 测试：hook harness 让 POST 持续失败 → 入口与设置页出现上述文案；让下一次重试成功
  → 文案消失、文件有 `locale: en`。
- `pnpm test`、`pnpm test:coverage`、`pnpm verify` 绿。

## 修复关联

`fix: direct` — store 增加独立的 `localeError`（失败即置、写回成功清除），
设置页显示「界面语言没有写入设置文件；H0 会按 zh 回退」的具体文案，入口按钮显示
`设置 · 语言未记录` / `Settings · Language not recorded`；重试成功后两者都恢复。
新增 hook 测试 `tests/contracts/cockpit-settings-client.test.mjs :: a failed locale
write is visible until a retry records it`（失败可见 → 重试成功 → 恢复档位）。
来源：[`2026-11-12-settings-locale-write-failure-not-retried`](2026-11-12-settings-locale-write-failure-not-retried.md)，
该卡只做了有界重试，漏了「失败可见」这条验收。
