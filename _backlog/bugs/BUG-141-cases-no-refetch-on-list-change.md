---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
---

# BUG-141: the cases home does not refetch when the workspace list changes under the same paths

## 症状

`Cases` 已经拿到一行 `case-a`（phase `intake`）。workspace list 发出更新（同一
workspace path，run 的 phase 变成 `framed`），`useCases` 的订阅让组件重渲染，
但 `/bizsim/cases` **没有再次请求**；页面继续显示旧 phase/question。Cases 契约
要求 home 显示每个 run 的 phase 和 question
（`openspec/specs/cockpit/spec.md`，“The cockpit has a cases home”）。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `useCases` 订阅
`list.subscribe` 只 `setVersion(v+1)`；`version` 的值没有进入 fetch effect 的依赖，
effect 仍是 `[key, refresh]`，`key` 是 workspace **路径**的 join。路径不变
（phase/question 变、run 增删）时 effect 不重跑。owner：
`packages/bizsim-pack/src/client/store.mjs`。boundary：真正切换 workspace 时仍要
刷新；`refresh` 按钮仍有效；dedupe/50 路径上限不变。证伪：list 更新后
`/bizsim/cases` 再请求一次并显示新 phase，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-client-r39.mjs` 的
`cases-no-refetch-on-list-change`：初始 `caseCalls=1`；触发 list 订阅后再
`settle`，`caseCalls` 仍是 1，rows 仍是旧 phase。探针挂载真 `dsh-bizsim-cases`
tab。

## 本该红的检查

`cockpit-cases.e2e.mjs` 覆盖初始加载、坏 row、session link，但没有覆盖“同一
workspace 的 list 更新（phase/question）”后的 refetch；`Cases` 的 refresh 按钮是
手动的，不是契约的自动更新。

## 修复编组

- 编组: cluster
- 共同契约: a list or form keeps its last good face: a workspace-list revision refetches the cases rows, a failed refresh keeps the rows it already had, a failed save still hands the pending locale off, and a read a save superseded never overwrites it.
- 同组: BUG-145-cases-error-hides-last-rows, BUG-160-settings-locale-starved-by-failed-save, BUG-161-settings-read-after-save-stale
- 不并组: BUG-140/144/162/163 是 projection store 与 Decision view（已归档）；本组是 cases 列表与 settings 表单的刷新/提交顺序。

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `a workspace list update refetches the cases rows`
  同时保持初始加载、路径切换、50 路径上限、坏 row 降级、refresh 按钮。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/store.mjs`。同类位置：
[BUG-140](../_archive/bugs/BUG-140-projection-stale-data-after-no-run.md) 的 projection store 也是
“新信号没有压过旧数据”。
