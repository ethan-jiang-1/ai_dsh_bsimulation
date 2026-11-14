---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-cockpit-client-state
---

# BUG-066: store 在最后一个 subscriber 离开后仍继续 poll

## 症状

最后一个 projection subscriber 离开后，store 仍每 2s 继续 fetch：

```text
fetches before unsubscribe: 1
fetches 4.3s after the last subscriber left: 3
listener notifications after unsubscribe: 1
poll timer armed with zero listeners: true
```

切换案件/会话后仍持续打 host；listener 已为 0，timer 还活着。

## 根因

`packages/bizsim-pack/src/client/store.mjs`：

- `load(key)` 的成功/失败分支都无条件 `schedule(key)`；
- `schedule` 不检查 `current.started` / `listeners.length`；
- `subscribe` 的 cleanup 只 `started=false; pause(key)`，但 in-flight `load` 的响应
  回来后会再次 `schedule`，重新武装 timer。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-poll-leak.mjs
```

脚本持有第一次 fetch，unsubscribe 后再 resolve，等 4.3s；输出如上。

## 本该红的检查

store 的 poll 生命周期测试只覆盖“有 subscriber 时轮询”，没有“最后一个
subscriber 离开后，in-flight 响应不得重新 arm timer”。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` ::
  `a late projection response does not rearm polling after unsubscribe`。
- `schedule` 或 `load` 检查 `current.started`/listeners；cleanup 后 in-flight 响应
  只更新缓存，不再 schedule。
- 不改变 focus/visibility 的刷新行为（重新订阅时应能恢复）。

## 修复关联

- 期望 `fix: direct`（store 生命周期）。
- oracle：store 自己的 subscription/pause 契约；无 acceptance line，但这是
  “last subscriber leaves ⇒ stop polling”的直接实现。
