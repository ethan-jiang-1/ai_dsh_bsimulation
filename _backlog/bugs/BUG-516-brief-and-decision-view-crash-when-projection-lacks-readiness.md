---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
