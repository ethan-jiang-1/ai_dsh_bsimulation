---
status: 已修
opened: 2026-11-12
severity: P2
fix: settings-store-lifecycle
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Bounded read retry and second-subscriber recovery; hook test, pnpm test 1080 pass, verify:fast PASS
---

# BUG-030: 设置读取失败后不重试，入口一直不可用且 locale 不落盘

## 症状

设置入口/页面第一次 `GET /bizsim/run-settings` 失败（500、短暂断网、host 重启）后：

- 入口显示 fallback（`Settings`），设置页显示错误；
- 只要组件不卸载，**不会再次请求**；
- 即使再挂载第二个消费者（例如同时打开设置页和入口），`subscribeSettings` 看到
  `current.started = true`，只把错误快照发给新订阅者，不触发重读；
- 因此 locale 不会补写，H0 仍可能回退 `zh`。

## 根因

- [`subscribeSettings`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L128)
  只在 `!current.started` 时调用 `loadSettings`；第二次订阅直接 `listener(snapshot)`。
- [`loadSettings`](../../packages/bizsim-pack/src/client/parts/31-settings-store.js#L28)
  的 `catch` 设置 `error` 后没有重试、退避或 `started = false`；缓存进入永久错误态。
- `useSettings` 的 effect 依赖只有 `[workspace]`；错误后没有状态变化触发重读。

## 复现

```sh
node runtime/tmp/explore/round2-store.mjs
# R2-1 GET failure retry: no retry while mounted — first-text="Settings" gets=1 calls=1
```

脚本让第一次 GET 返回 500、第二次本可成功；挂载入口后再挂载设置页，GET 次数仍是 1。

## 修好判据

- 读取失败后有一次有界重试/退避（或在第二个消费者订阅时重读），成功后恢复正常；
  持续失败不无限打 host。
- 重试期间入口保持 fallback，不声称档位；设置页显示可恢复状态。
- locale 在读取恢复后补写，en 界面 H0 得到 `en`。
- 测试：首读失败→重试成功；首读失败→持续失败不循环；第二个订阅者能触发恢复；
  `R2-1` 负例变绿。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: settings-store-lifecycle`（已归档，2026-11-13；review: agent）。修复：设置读取
失败后有界重试（最多 2 次、渐进延迟），成功后恢复正常，持续失败停止；重试期间入口
保持 fallback，设置页显示错误态。证据：
`tests/contracts/cockpit-settings-client.test.mjs :: a failed settings read retries
and recovers while mounted`；change 记录 hook 测试 10 pass。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R2-X2。
