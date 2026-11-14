---
status: 已修
opened: 2026-11-12
severity: P2
fix: settings-store-lifecycle
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Per-workspace write queue and stale-response guard; bounded read/locale retries; cwd clear; 10 hook tests, pnpm test 1080 pass, verify:fast PASS
---

# BUG-026: locale 同步与用户保存竞态，旧 POST 会覆盖新档位

## 症状

客户端在挂载设置入口/页面时会自动 POST 一次 `locale`（`syncSettingsLocale`），这次
POST 携带的是**当时的整份 settings**。如果它在网络上延迟，而用户在设置页随后把档位
从 `auto` 改成 `fast`：

1. locale POST（`pace: auto, locale: en`）先发出；
2. 用户保存（`pace: fast, locale: en`）先完成，文件/服务端变成 fast；
3. locale POST 后完成，服务端按请求顺序最后写入 **auto**；
4. 客户端收到 locale 响应后也把 `current.settings` 设回 auto，入口标签从
   `设置 · 快` 退回 `设置 · 自动`。

用户的档位被一次并非用户操作的 locale 写入覆盖。

## 根因

- [`syncSettingsLocale`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L150)
  用 `saveSettings(workspace, settingsLocalePatch(current.settings, locale))` 发整份
  settings；它与用户保存没有先后队列。
- [`saveSettings`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L72)
  没有 request sequence / write chain；每次 POST 完成后直接覆盖
  `current.settings` 和 `current.persisted`。
- 服务端 `writeRunSettings` 是整文件替换，没有 revision/CAS，因此服务端顺序决定最终值。

## 复现

```sh
node runtime/tmp/explore/round2-store.mjs
# R2-3: delayed locale POST overwrote fast
# server={"pace":"auto",...,"locale":"en"}
# posts=[{"pace":"auto","locale":"en"},{"pace":"fast","locale":"en"}]
```

脚本用可控延迟的 fetch：第一个 locale POST 挂起，用户点击 fast，fast POST 完成，
然后放行 locale POST；服务端最终变成 auto，入口也能观察到回退。

## 修好判据

- 同一 workspace 的设置写入串行化（write chain）或带 revision/CAS；**后发起的用户
  保存在最终文件中胜出**，locale 同步不能覆盖更新的用户设置。
- 响应乱序时，旧响应不得把 `current.settings` / `current.persisted` 从新值改回旧值；
  入口标签与文件一致。
- locale 同步应只补 `locale`（或至少用最新快照），不能把旧快照整份写回。
- 测试：延迟 locale POST + 用户 fast 保存；最终文件 fast、入口 `设置 · 快`；
  反向顺序（locale 后到）也不回退；并发两次用户保存最终取最后一次。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: settings-store-lifecycle`（已归档，2026-11-13；review: agent）。修复：每
workspace 的设置写入串行化（write chain），延迟的 locale POST 不能覆盖其后发起的
用户保存；乱序响应不回退 `settings` / `persisted`。证据：
`tests/contracts/cockpit-settings-client.test.mjs :: a delayed locale write cannot
overwrite a later user save`（以及 `a stale locale retry does not overwrite a newer
locale`）；change 记录 hook 测试 10 pass。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R2-X2。
