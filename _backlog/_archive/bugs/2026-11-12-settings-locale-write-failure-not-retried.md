---
status: 已修
opened: 2026-11-12
severity: P2
fix: settings-store-lifecycle
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Bounded locale retry with persisted snapshot; hook test, pnpm test 1080 pass, verify:fast PASS
---

# Bug: locale 写入失败不重试，英文界面 H0 仍可能回退 zh

## 症状

英文界面的设置入口/页面挂载时，`syncSettingsLocale` 会 POST `locale: en`。如果这次
POST 失败（500/网络错误），客户端只把 `saveError` 置上：

- 入口显示裸的 `Settings`（不声称档位，符合 fallback）；
- 设置文件里没有 `locale`；
- `useRunSettings` 的 effect 因为 `current.settings.locale` 已被乐观地写成 `en`，
  认为已经同步，不会重试；
- 用户随后走 H0，`bsim init` 读不到 `locale`，回退 `zh` 并只写一条 stderr warning。

结果是英文界面仍然生成中文交付，且 UI 没有任何「语言没记录」的提示。

## 根因

- [`syncSettingsLocale`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L150)
  只发一次，`current.localeSyncing` 在 `saveSettings` 完成后清掉，但没有任何重试或
  失败回退。
- `saveSettings` 在失败时保留 `current.settings = next`（含乐观 `locale: en`），
  `syncSettingsLocale` 下一次 effect 看到 `settings.locale === want` 直接返回。
- `useRunSettings` 的 effect 依赖 `view.settings` / `view.loading`，但失败后这些不再
  变化，所以没有第二次机会。
- H0 只依赖文件；`start` skill 会看到没有 locale 并回退，但用户已经以为界面语言
  会跟随。

## 复现

```sh
node runtime/tmp/explore/round2-store.mjs
# R2-2: no retry after failure — text="Settings" posts=1
```

脚本让 GET 成功（`locale: null`）、POST 500；挂载入口后只发生一次 POST，后续
`settle` 不再重试，文件/缓存没有 `locale`。

## 修好判据

- locale 写入失败时：要么按有界退避重试（例如 1 次 / 短延迟），要么把乐观
  `settings.locale` 回退到 `persisted.locale` 并允许 effect 重新触发；不能永久停在
  「看起来已同步」。
- 失败可见：入口或设置页给一个可读的「语言未记录」状态，而不是只有通用失败。
- live/集成证据：en 界面 + 第一次 locale POST 失败 + 恢复后，`_run-settings.json`
  有 `locale: en`，H0 的 `state.language` 为 `en`。
- 测试：POST 失败一次后重试成功；持续失败不无限重试；成功后只写一次；现有
  `R2-2` 负例变绿。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: settings-store-lifecycle`（已归档，2026-11-13；review: agent）。修复：locale
写入失败按有界退避重试（最多 2 次，`localeWanted` 保证只重试最新 locale），成功
后只写一次；持续失败不无限打 host。证据：
`tests/contracts/cockpit-settings-client.test.mjs :: a failed locale write retries and
records the interface locale`、`:: a stale locale retry does not overwrite a newer
locale`。

失败可见性当时未实现：入口只有裸 `Settings`、设置页只有通用「保存失败」。该缺口由
[`2026-11-12-settings-locale-failure-invisible`](2026-11-12-settings-locale-failure-invisible.md)
补齐（独立的 `localeError` → 入口 `设置 · 语言未记录`、设置页
`settings.localeUnrecorded`，重试成功后清除）。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R2-X2/X4。
