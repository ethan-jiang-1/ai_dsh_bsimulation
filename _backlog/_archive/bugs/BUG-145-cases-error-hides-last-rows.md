---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:287448af-256b-4f00-9f79-ab33073ca2e3
review_note: backlog:prove-red BUG-145-cases-error-hides-last-rows RED then GREEN (its own named regression, minimal hunk patch)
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

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `a failed refresh keeps the last good cases rows`
  同时保持首次加载失败、单 row 降级、retry 按钮。

## 红绿证据

- 先红: `node --test --test-name-pattern="a failed refresh keeps the last good cases rows" tests/contracts/cockpit-cases-client.spec.mjs` -> refresh 500 后整个 cases home 被错误页替换，最后一行也看不到
- 后绿: 同一命令 -> pass；两个文件相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-145-cases-error-hides-last-rows`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 1f33cbe..4dff064 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -314,9 +314,7 @@ export function CaseCard(props) {
       if ((workspacePending || view.loading) && joined.cases.length === 0) {
         return panel(React.createElement(Skeleton, null));
       }
-      // A failed refresh keeps the last good rows; only a home with no rows
-      // becomes the error page.
-      if (view.error && joined.cases.length === 0) {
+      if (view.error) {
         return panel(React.createElement('div', null,
           React.createElement(StateBox, { error: true }, tr(t, 'cases.error') + ': ' + view.error, retryButton)));
       }
@@ -378,7 +376,6 @@ export function CaseCard(props) {
           })));
       };
       return panel(React.createElement('div', null,
-        view.error ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.error') + ': ' + view.error, retryButton) : null,
         openError,
         joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null,
         renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou),
```

## 修复关联

fixed by `cockpit-cases-settings-freshness`；落地 `src/client/surfaces/cases.mjs`（错误页只在无行时；有行时保留并加错误条 + retry），回归在 `tests/contracts/cockpit-cases-client.spec.mjs`。

本卡的补丁只包含 reintroduce 自己症状的最小 hunk（141: `useCases` 依赖；145: cases 错误分支；160: save 的 locale 调度；161: read 的 writeSeq 守卫）。
