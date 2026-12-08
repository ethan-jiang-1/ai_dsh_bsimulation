---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-settings-whatif-and-surfaces
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Archived with Batch B cluster fix-cockpit-settings-whatif-and-surfaces; independent review by subagent:e20a4bd5 PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-516: Brief and DecisionView throw uncaught TypeError when projection payload omits readiness

## 症状

在真实 Chromium ReactDOM 中，当 `/bizsim/projection` 返回缺少 `readiness` 字段的半截/降级投影对象（`{ run: { id: 'case-noready', path: '...' }, missing: [] }`）时，`Brief` 与 `DecisionView` 直接抛出未捕获异常 `TypeError: Cannot read properties of undefined (reading 'state')` 导致整块面板白屏崩溃（被 ErrorBoundary 捕获）。

## 根因

`Brief`（`packages/bizsim-pack/src/client/surfaces/brief.mjs`）和 `DecisionView`（`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`）在 `else if (p.readiness.state === 'not_ready')` 分支未先判空 `p.readiness`（同类的 `ProcessTab` 与 `CaseDetailPane` 均有 `p.readiness && ...` 防护）；此外 `briefNotReady` 中的 `p.run && p.run.phase` 标签在 `buildProjection()` 从未输出 `run.phase` 时亦为死代码。

- Boundary：带有完整 `readiness` 的正常简报渲染与 `no-run`/`legacy` 状态分流保持不变；缺失 `readiness` 时应安全降级至 `not_ready` 视图而不抛异常。
- Falsification：若传入 `{ run: { id: 'case-noready', path: '/ws/runs/case-noready' }, missing: [] }` 时 `Brief` 与 `DecisionView` 正常渲染非崩溃态，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { hooksRuntime, settle } from "./tests/helpers/client-hooks.mjs";
import { setReact } from "./packages/bizsim-pack/src/client/react.mjs";
import { Brief } from "./packages/bizsim-pack/src/client/surfaces/brief.mjs";
import { entry, resetStore } from "./packages/bizsim-pack/src/client/store.mjs";
const rt = hooksRuntime(); setReact(rt.React);
resetStore();
entry("/ws/runs/case-noready").data = { run: { id: "case-noready", path: "/ws/runs/case-noready" }, missing: [] };
try {
  await settle(rt, Brief, { t: (k) => k, sessionId: "s-nr", useSessions: (fn) => fn({ byId: { "s-nr": { cwd: "/ws/runs/case-noready" } } }) });
} catch (e) { console.log("crashed:", e.message); }
'
```

真实 Chromium ReactDOM 实测输出：ErrorBoundary 捕获 `TypeError: Cannot read properties of undefined (reading 'state')`。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 仅向 `Brief`/`DecisionView` 喂入完整 `p.readiness` 结构，未测试缺少可选顶层键时的容错降级。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-481-pace-command-clobbers-evidence-and-output-before-hydration
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: Brief and DecisionView fall back cleanly when projection payload omits readiness
- 边界保持绿色: normal `not_ready` and `ready` projections render as before.

## 红绿证据

- 先红: `node --test --test-name-pattern="Brief and DecisionView fall back cleanly" tests/contracts/cockpit-client.spec.mjs` -> failed (`TypeError: Cannot read properties of undefined (reading 'state')`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -188,5 +188,5 @@
           React.createElement('div', null, tr(t, 'brief.legacy')),
           React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
-      } else if (!p.readiness || p.readiness.state === 'not_ready') {
+      } else if (p.readiness.state === 'not_ready') {
         body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, inputActions: props.inputActions });
       } else {
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -298,5 +298,5 @@
       React.createElement('div', null, tr(t, 'brief.legacy')),
       React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
-  } else if (!p.readiness || p.readiness.state === 'not_ready') {
+  } else if (p.readiness.state === 'not_ready') {
     body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, inputActions: props.inputActions, openView: props.openView });
   } else {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/client/surfaces/brief.mjs` (`Brief`)
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs` (`DecisionView`)
- `tests/contracts/cockpit-client.spec.mjs`
