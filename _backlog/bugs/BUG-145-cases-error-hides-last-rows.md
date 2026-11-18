---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
---

# BUG-145: a failed cases refresh replaces the last good rows with an error page

## 症状

Cases 已经成功显示一行 `case-a`。用户点 Refresh（或 `useCases` 因 refresh 重跑），
第二次 `/bizsim/cases` 返回 500；`useCases` 的 catch 保留了 `rows`（注释说
“one failed refresh must not blank the whole cases home”），但
`Cases` 在 `if (view.error)` 分支直接返回错误页，排在 `joined.cases` 之前。
结果：一次瞬时 500 把整个 cases home 换成错误页，最后一行也看不到，只能再点
Refresh。探针 `probe-cases-error.mjs` 记录 `calls=2`，第二次 500。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `useCases` catch
`setView(current => ({loading:false, rows: current.rows, error: error.message}))`，
保留 rows；[cases.mjs](../../packages/bizsim-pack/src/client/surfaces/cases.mjs) 的
`Cases` 却在 `if (view.error) return panel(error)` 里先于 `joined.cases` 渲染，
rows 被隐藏。owner：`packages/bizsim-pack/src/client/surfaces/cases.mjs`。
boundary：首次加载失败的 error 页保留；刷新失败应保留 last-good rows + 错误提示；
retry 仍可用。证伪：刷新 500 后仍能看到 `case-a`，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-cases-error.mjs`：第一次
`/bizsim/cases` 200 一行，点 Refresh，第二次 500；`calls=2`。代码分支：
`Cases` 的 `if (view.error)` 在 `joined.cases` 之前返回。探针的 tree 展开受
hooks 限制，但 fetch 序列和分支是确定的。

## 本该红的检查

Cases 的 refresh 错误路径。`cockpit-cases.e2e.mjs` 覆盖初始坏 row 降级和
`refresh` 按钮，但没有覆盖“成功之后刷新失败仍保留 last-good rows”。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-141（the list or form keeps its last good face）
- 同组: BUG-141-cases-no-refetch-on-list-change（primary）

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `a failed refresh keeps the last good cases rows`
  同时保持首次加载失败、单 row 降级、retry 按钮。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/surfaces/cases.mjs`。同类位置：
[BUG-141](BUG-141-cases-no-refetch-on-list-change.md) 的 refresh 信号；
[BUG-140](../_archive/bugs/BUG-140-projection-stale-data-after-no-run.md) 的“旧数据 vs 新失败”取舍。
