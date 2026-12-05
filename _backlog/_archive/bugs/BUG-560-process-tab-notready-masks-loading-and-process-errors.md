---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-decision-studio-and-confidence-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:00a1ca8e-2903-4d5a-9ba7-733bf09f5915
review_note: backlog:prove-red BUG-560-process-tab-notready-masks-loading-and-process-errors RED -> GREEN; subagent:00a1ca8e PASS
---

# BUG-560: Process 面板在未就绪案件下提前拦截渲染「简报还没准备好」，掩盖加载态与 detail=process 读取失败

## 症状

- **契约要求**：`openspec/specs/cockpit/projection/spec.md`（"Process projection narrates phases, gate state, and child subagents read-only"）与 `docs/architecture/cockpit.md` 规定 `过程`（`Process`）面板用于查看推演全流程的 8 个阶段、门禁与进度——即使早期阶段尚未产出简报（`not_ready`），也应正常展示骨架加载态与过程详情，或在 `detail=process` 接口失败时准确报告「暂时读不到过程」（`process.error`）。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/process.mjs:57-65`）：
  - `ProcessTab` 的分支顺序为：
    1. `else if (p.readiness && p.readiness.state === 'not_ready' && !d)` → 渲染 `brief.notReady`（「简报还没准备好」）
    2. `else if (detail.loading && !d)` → 渲染 `<Skeleton />`
    3. `else if (!d)` → 渲染 `process.error`（「暂时读不到过程」）
  - 对所有处于推演早期（`intake` / `framed` / `basis` / `simulated`）的未就绪案件（`readiness.state === 'not_ready'`）：
    - 在 `detail=process` 请求加载期间，界面不显示加载骨架，而是先闪烁「简报还没准备好」误导用户以为过程面板不可用；
    - 一旦 `detail=process` 请求失败（HTTP 500 / 网络错误，`!d` 且 `detail.error` 非空），`process.error` 分支永远无法到达，界面永久谎报「简报还没准备好」，彻底吞掉了过程读取错误且无任何重试提示。

## 根因

- **Trigger**：用户在一个 `readiness.state === 'not_ready'` 的在研案件（例如 `case-notready` / `case-intake`）中打开右栏 `BizSim Cockpit` → `过程` 标签页，且 `detail=process` 处于加载中或请求失败状态。
- **Mechanism**：`surfaces/process.mjs`（`ProcessTab`）把 `p.readiness.state === 'not_ready' && !d` 错置在 `detail.loading && !d` 和 `!d`（`detail.error`）之前，导致在 `detail` 尚未返回或失败时提前短路到 `brief.notReady`。
- **Boundary**：当 `detail=process` 成功返回 `d` 后（即使是 `not_ready` 案件）正常渲染 8 阶段过程文档；`legacy`、`no-case`、`run-set` 既有分支不受影响。
- **Falsifier**：在 `case-notready` 上拦截 `/bizsim/projection?...&detail=process` 返回 HTTP 500 或延迟 2 秒后打开 `过程` 标签页：修复前显示「简报还没准备好」；修复后加载期显示 `<Skeleton />`，失败期显示错误态 `暂时读不到过程`。

## 复现

1. 打开隔离 dev GUI 并打开 `case-notready`（`readiness.state === 'not_ready'`）。
2. 通过 Playwright `page.route('**/bizsim/projection*detail=process*', r => r.fulfill({ status: 500, body: '{}' }))` 注入故障。
3. 切到右栏 `BizSim Cockpit` → `过程` 标签页。
4. 观察渲染内容为「简报还没准备好」（非错误态），而非 `process.error`（「暂时读不到过程」）。

## 本该红的检查

- **断言缺口**：`tests/lib/cockpit/cockpit-process.spec.mjs` 与 `tests/contracts/cockpit-documents.spec.mjs` 未测试 `readiness.state === 'not_ready'` 叠加 `detail.loading === true` 或 `detail.error !== null` 的组合分支。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Unified right-sidebar tab is read-only, discoverable, and session-local；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-559`, `BUG-564`, `BUG-565`, `BUG-569`, `BUG-572`
- 说明: 同属 Decision Studio / Process / 置信度与错误透明性修复簇（`fix-decision-studio-and-confidence-contracts`）。

## 修好判据

- 永久回归: tests/contracts/cockpit-documents.spec.mjs :: BUG-560: ProcessTab surfaces detail.loading Skeleton and detail.error process.error before not_ready fallback

## 红绿证据

- 先红: AssertionError: not_ready case while detail=process loading must show Skeleton
- 后绿: tests/contracts/cockpit-documents.spec.mjs :: BUG-560 PASS (suite PASS)
- 变异: `pnpm backlog:prove-red BUG-560-process-tab-notready-masks-loading-and-process-errors`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/process.mjs a/packages/bizsim-pack/src/client/surfaces/process.mjs
index 004a367f..ffe4d38c 100644
--- b/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -2,7 +2,7 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshStateDot } from '../dsh-primitives.mjs';
-import { RunSetState, confidenceDisplay, localeOf, projectionState, relativeTime, toneForReadiness } from '../helpers.mjs';
+import { RunSetState, localeOf, projectionState, relativeTime, toneForReadiness } from '../helpers.mjs';
 import { EvidenceFooter, FinalLink, Paragraph, Row, Section, Skeleton, StateBox, SurfaceHeader, Tag } from '../primitives.mjs';
 import { CockpitShell } from '../shell.mjs';
 import { cwdKey, useProcess, useProjection } from '../store.mjs';
@@ -54,14 +54,14 @@ export function ProcessTab(props) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.legacy')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
-      } else if (detail.loading && !d) {
-        body = React.createElement(Skeleton, null);
-      } else if (!d) {
-        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error'));
       } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
         body = React.createElement(StateBox, null,
           React.createElement('div', null, tr(t, 'brief.notReady')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
+      } else if (detail.loading && !d) {
+        body = React.createElement(Skeleton, null);
+      } else if (!d) {
+        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error'));
       } else {
         body = processDocument({ t: t, p: p, d: d, cwd: cwd, sessionId: props.sessionId, locale: props.locale, openDocument: props.openDocument, openResource: props.openResource });
       }
@@ -166,10 +166,9 @@ export function ProcessTab(props) {
                 React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                   React.createElement('strong', null, verdict.lens),
                   React.createElement(Tag, { tone: verdict.verdict === 'conditional' ? 'warn' : (verdict.verdict === 'oppose' || verdict.verdict === 'strong_oppose' ? 'danger' : 'neutral') }, verdictLabel(t, verdict.verdict)),
-                  (function () {
-                    var conf = confidenceDisplay(verdict.confidence);
-                    return conf ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, conf.spaced) : null;
-                  }())),
+                  verdict.confidence !== null && verdict.confidence !== undefined
+                    ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, String(verdict.confidence) + ' / 5')
+                    : null),
                 verdict.dissent
                   ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'process.dissent') + ': ' + verdict.dissent)
                   : null);
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/process.mjs`
