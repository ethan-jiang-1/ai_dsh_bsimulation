---
status: 修就绪
opened: 2026-12-04
severity: P1
fix: fix-cases-hub-and-doc-actions
family: none
---

# BUG-456: Cases 右侧详情预览传入 sessionId=null，点击 FINAL 及所有案例文档按钮均静默失效

## 症状

在 `Cases` 主从列表右侧打开任意案件的详情预览面板（`CaseDetailPane`）后，面板内的“打开完整简报 FINAL”（`FinalLink`）以及证据区全部文档链接（`BASIS.md`、`SCENARIOS.md`、`DECISION.md` 等）点击后没有任何反应，既不打开右侧文档预览也不报错。

## 根因

`packages/bizsim-pack/src/client/surfaces/cases.mjs` 中 `CaseDetailPane` 渲染 `FinalLink`、`briefNotReady` 和 `briefDocument` 时硬编码传入 `sessionId: null`；而这些文档按钮统一调用 `props.openDocument(props.sessionId, props.runPath, relPath)`，最终落到 `packages/bizsim-pack/src/client/dsh-primitives.mjs` 的 `openCaseDocument(sidebarRight, sessionId, runPath, relPath)`，该函数开头即检查 `if (... || !sessionId || !runPath) return false`，直接静默返回 `false` 而未调用 `sidebarRight.openResource`。trigger 为用户在 `Cases` 右侧详情预览（即便该案件本身已有 `selected.row.sessionId` 或当前页面已有活跃会话 `resolvedSessionId`）中点击任何文档链接，mechanism 为 `CaseDetailPane` 未传递可用 `sessionId` 且 `openCaseDocument` 无任何备用处理或禁用状态，symptom 为看似可点的核心交互按钮全数成为死链。Adjacent boundary：带有真实会话 ID 的主区 `DecisionView`/`CockpitHub` 文档跳转不能受影响；可通过调用 `openCaseDocument(sidebarRight, null, runPath, "deliverables/FINAL.md")` 或在 `Cases` 预览窗点击 `FINAL` 观察是否触发 `openResource` 证伪。

## 复现

```sh
node --input-type=module -e '
import { openCaseDocument } from "./packages/bizsim-pack/src/client/dsh-primitives.mjs";
let opened = false;
const ok = openCaseDocument({ openResource() { opened = true; } }, null, "/ws/runs/case-1", "deliverables/FINAL.md");
console.log({ ok, opened }); // { ok: false, opened: false } — CaseDetailPane 正是以 sessionId: null 调用
'
```

## 本该红的检查

`tests/client/` 对 `Cases` 的单测仅断言了 `CaseDetailPane` 标题、“打开”和“关闭预览”按钮存在，未模拟点击其中的 `FINAL` / 文档链接验证 `openResource` 是否被调用。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Cases 列表分组、预览详情及右侧文档操作栏必须与运行目录命名规则、终态生命周期及会话资源地址契约保持一致。
- 同组: BUG-456, BUG-457, BUG-459
- 不并组: BUG-435（ExpertToolCard 角色图标）。

## 修好判据

- 永久回归: tests/contracts/cockpit-cases-client.spec.mjs :: CaseDetailPane forwards non-null sessionId to FINAL and document links
- 边界保持绿色: `sessionId` 通过 `selected.row.sessionId || props.sessionId` 解析并传入 `FinalLink` / `briefNotReady` / `briefDocument`，`DecisionView` 主区打开文档不变。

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
