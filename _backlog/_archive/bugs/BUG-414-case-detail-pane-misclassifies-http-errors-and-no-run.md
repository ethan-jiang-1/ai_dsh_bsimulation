---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-ui-state-routing-and-bilingual-copy
review: agent
reviewed: 2026-12-03
reviewer: subagent:631155ee-b3b3-4daa-a18f-a6a36a94fcec
review_note: C7b cockpit-ui-state-routing-and-bilingual-copy verified on 30a41ea0: 170/170 client tests + 126/126 bilingual tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-414: CaseDetailPane omits projectionState(view), mislabeling HTTP 500/corrupt JSON as brief.unreadable and rendering empty brief on no-run

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。注：与 `BUG-372`（`CaseDetailPane` 漏 `p.legacy`）同处 `CaseDetailPane`，修复时可协同编组。

## 症状

`packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `CaseDetailPane` 未复用 `helpers.mjs::projectionState(view)` 分类器（对比 `surfaces/brief.mjs:144-156`）：
1. 在 HTTP 500、畸形 JSON（`{not-valid-json`）与 `run-set-as-workspace`（400）下，全部错误渲染为 `brief.unreadable`（`"简报文件读不了"`），把服务端/网络故障误报为案件文件损坏（在进程内 React 18 与真实 Chrome CDP 注入中均已复现）。
2. 当 `/bizsim/projection` 返回 `200 { code: 'no-run' }` 时，因 `p` 非空而直接进入 `briefDocument()` 渲染空壳简报（`"可靠性: 证据未统计 反方 无已记录的反方 ..."`），而非 `brief.noCase`。

预期行为出处：`openspec/specs/cockpit/ui/spec.md`、`openspec/specs/cockpit/projection/spec.md`、`packages/bizsim-pack/src/client/helpers.mjs`（`projectionState`）。

## 根因

- **trigger**：`CaseDetailPane` 对选中案件发起 `/bizsim/projection?run=...` 后，收到 HTTP 500、畸形 JSON、`400 run-set-as-workspace` 或 `200 { code: 'no-run', run: null }`。
- **mechanism**：`packages/bizsim-pack/src/client/surfaces/cases.mjs::CaseDetailPane` 未调用单源分类器 `helpers.mjs::projectionState(view)`，直接以 `view.error && !p` 一律渲染 `brief.unreadable`，并在 `200 { code: 'no-run' }`（`p` 非空）时落入 `briefDocument()`。
- **symptom**：服务端 500 / 畸形 JSON / `run-set-as-workspace` 被误报为「简报文件读不了」，`200 no-run` 渲染出空壳简报。
- **boundary**：与 `Brief` 复用同一份 `projectionState(view)` 分流（`loading` -> `run-set` -> `no-case` -> `!p` 报 `brief.error` -> `p.legacy` -> `not_ready` -> `briefDocument`）。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave1-lifecycle-races.mjs
node runtime/explore/c8-r2-2026-12-02/repro/wave5-error-injection.mjs
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave1-lifecycle-races.json`、`wave5-error-injection.json`。

## 本该红的检查

- `CaseDetailPane` 单测未覆盖 HTTP 500、畸形 JSON、`run-set-as-workspace` 与 `200 { code: 'no-run' }` 的状态分流。

## 修复编组

- 编组: cluster
- 共同契约: 客户端所有 UI 视图状态路由（`projectionState`/`legacy`）、双语词典完整度与错误文案本地化均以唯一协议枚举与统一分类器为源（Family F9b）
- 同组: BUG-352, BUG-372, BUG-411, BUG-413, BUG-414
- 不并组: BUG-407/408/409/410/412（C7a：客户端异步生命周期与缓存隔离，已归档）

## 修好判据

- 永久回归: tests/contracts/cockpit-cases-client.spec.mjs :: CaseDetailPane classifies HTTP 500, corrupt JSON, run-set-as-workspace, and 200 no-run via projectionState

## 红绿证据

- 先红: `node --test --test-name-pattern="CaseDetailPane classifies HTTP 500, corrupt JSON, run-set-as-workspace, and 200 no-run via projectionState" tests/contracts/cockpit-cases-client.spec.mjs` -> FAIL (`HTTP 500 must render brief.error`, rendered `brief.unreadable`)
- 后绿: 同一命令 -> pass (1/1); 客户端契约 170/170 pass
- 变异: `pnpm backlog:prove-red BUG-414-case-detail-pane-misclassifies-http-errors-and-no-run`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -94,8 +94,4 @@
     ? React.createElement(Skeleton, null)
-    : state.kind === 'run-set'
-      ? React.createElement(RunSetState, { t: t, workspace: state.workspace, runSet: selected.row.path })
-      : state.kind === 'no-case'
-        ? React.createElement(StateBox, null, React.createElement('div', null, tr(t, 'brief.noCase')), React.createElement('div', null, tr(t, 'brief.noCaseHint')))
-        : !p
-          ? React.createElement(StateBox, { error: true }, tr(t, 'brief.error'))
+    : view.error && !p
+      ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'brief.unreadable'))
           : p.legacy
```

## 修复关联

- 修复 change：`cockpit-ui-state-routing-and-bilingual-copy`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/cases.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-cases-client.spec.mjs`、`tests/contracts/cockpit-client.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`CaseDetailPane` 接入唯一投影状态分类器 `helpers.mjs::projectionState(view)`，不再将 HTTP 500/畸形 JSON/`run-set-as-workspace` 误报为 `brief.unreadable`，也不再在 `200 no-run` 下渲染空壳简报。
