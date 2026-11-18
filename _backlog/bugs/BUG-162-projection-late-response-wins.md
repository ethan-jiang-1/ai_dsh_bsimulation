---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
---

# BUG-162: an older projection response overwrites the newer one

## 症状

Brief 的 projection 有一个 GET 在飞行；用户 focus（或 auto-bind 的 reload）发起
第二个 GET。第二个先返回并渲染 `newer`；随后第一个返回，把 `newer` 覆盖成
`older`。用户看到旧 case 数据，最长到下一次 2s poll。一个 no-run 的旧响应也可
把刚 bind 成功的 panel 打回 no-case。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `load` 没有
per-key request sequence；每个 `.then`/`.catch` 无条件写
`current.data/error/failure`，subscribe→load、window focus、`view.reload` 可以
重叠。owner：`packages/bizsim-pack/src/client/store.mjs`。boundary：正常单请求、
late response after unsubscribe 不 rearm poll、轮询 2s 不变；旧请求的响应不能
覆盖新请求。证伪：旧响应最后落地但页面保持 newer，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/client/probe-lifecycle.mjs` 的 P5：
mount Brief；window focus 发 request 2；先 resolve newer → tree `newer`；再
resolve request 1 → tree `older`，`newer` 消失，gets=2。

## 本该红的检查

cockpit 的 one projection/“one refresh SHALL update both”
（`openspec/specs/cockpit/spec.md`）。现有
[cockpit-client.spec.mjs](../../tests/contracts/cockpit-client.spec.mjs) 的 late
test 只断言 unsubscribe 后不 rearm timer，没有重叠两个已 resolve 的读。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-140（the projection renders the latest fact for its session）
- 同组: BUG-140-projection-stale-data-after-no-run（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `an older projection response cannot overwrite a newer one`
  同时保持单请求、unsubscribe timer、focus/reload、no-run 分类。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/store.mjs`。同类位置：
[BUG-161](BUG-161-settings-read-after-save-stale.md) 的“旧响应压新值”。
