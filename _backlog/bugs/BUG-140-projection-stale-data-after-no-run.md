---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-projection-freshness
---

# BUG-140: the projection keeps stale data after a no-run response

## 症状

一个 session 的 projection 先返回 200（`run.id = case-a`），随后主机返回
`404 {code:'no-run'}`。`projectionState(view)` 仍然返回 `ready`，`Brief` 继续渲染
`case-a`；页面不会切到 `brief.noCase` 的空态。契约要求“A session without a case
reads as empty, not as an error”（`openspec/specs/cockpit/spec.md`，projection
codes 段）。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `load` 在失败分支
只写 `current.error` / `current.failure`，**不清 `current.data`**；
[helpers.mjs](../../packages/bizsim-pack/src/client/helpers.mjs) 的
`projectionState` 先 `if (view.data) return {kind:'ready'}`，再读 `view.failure`。
于是“上一次成功的数据 + 这一次 no-run 的 failure”被分类成 ready。owner：
`packages/bizsim-pack/src/client/store.mjs` + `helpers.mjs`。boundary：真正的
ready / loading / run-set / no-case / error 分类不变；`no-run` 必须压过旧 data。
证伪：第二次 404 后页面显示 no-case 空态，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-client-r39.mjs` 的
`projection-stale-after-no-run`：`projections=2`，`secondHasCase=true`，
`secondHasNoCase=false`。探针挂载真 `dsh-bizsim-pack` tab，用真 hook runtime；
第二个 projection 404 后仍渲染 `case-a`。

## 本该红的检查

`cockpit` 的 no-run 空态。`cockpit-first-screen.spec.mjs` / `cockpit-client.spec.mjs`
覆盖首次 no-run，但没有覆盖“成功之后又 no-run”的同 key 过渡。

## 修复编组

- 编组: cluster
- 共同契约: the cockpit renders the latest successful projection for the session it was opened on — a no-case response clears stale data, the view is keyed by the session it belongs to, and an older response never overwrites a newer one.
- 同组: BUG-144-decision-view-inject-drops-session, BUG-162-projection-late-response-wins, BUG-163-decision-view-no-cwd-hides-fetched-data
- 不并组: BUG-141/145/160/161 是 cases/settings 的刷新与表单（另一 change）；本组是 projection store 与 Decision view 的会话身份/时序。

## 修好判据

- 永久回归: `tests/contracts/cockpit-first-screen.spec.mjs` :: `a no-run response clears the previous projection data`
  同时保持首次 no-run、run-set-as-workspace、真实 ready、loading 的分类。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/store.mjs` +
`packages/bizsim-pack/src/client/helpers.mjs`。同类位置：
[BUG-141](BUG-141-cases-no-refetch-on-list-change.md) 的 cases store 也是“数据与
刷新信号不同步”。
