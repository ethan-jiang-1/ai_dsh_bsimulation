---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cases-hub-and-doc-actions
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e2a686b3-d791-49a2-9441-e307f150780c
review_note: reviewed 91633e3a; backlog:prove-red RED->GREEN passed
---

# BUG-457: Cases 筛选栏 filterItems 漏判 status=superseded，已替代终态案件在“进行中”显示而在“已关闭”隐藏，与 All 分组矛盾

## 症状

对于 `status: "superseded"` 且 `phase !== "closed"`（如在 `intake`/`basis` 阶段被替代的终态案件，`pending: null`）的案件：
- 在 `Cases` 默认 `All`（全部）分组下，被归类在 `Closed`（已关闭）分组；
- 切换到顶部筛选标签 `Active`（进行中）时，该已替代终态案件错误出现在“进行中”列表里；
- 切换到 `Closed`（已关闭）筛选标签时，该案件又完全消失，与 `All` 分组及案件终态语义矛盾。

## 根因

`packages/bizsim-pack/src/client/cases.mjs` 的 `groupCases` 将 `phase === 'closed' || status === 'superseded'` 统一划入 `groups.closed`（与 `cockpit/projection.mjs`、`cockpit/process.mjs`、`lib/navigation.mjs` 的终态定义一致）；但同一视图的 `packages/bizsim-pack/src/client/surfaces/cases.mjs` 中 `filterItems` 在处理 `active` 与 `closed` 过滤时只检查了 `item.row.phase === 'closed'`，漏掉了 `item.row.status === 'superseded'`。trigger 为存在任意于非 `closed` 阶段被 `supersede` 的案件，mechanism 为 `filterItems` 与 `groupCases` 对终态判断不一致，symptom 为“进行中”和“已关闭”筛选视图互相矛盾且与 `All` 分组冲突。Adjacent boundary：`pending` 案件优先归 `needsYou`、`phase === 'closed'` 归 `closed` 的行为须保持不变；可通过向 `groupCases` 与 `Cases` 组件传入 `{ phase: 'basis', status: 'superseded', pending: null }` 并分别切换 `All`/`Active`/`Closed` 过滤标签证伪。

## 复现

```sh
node --input-type=module -e '
import { groupCases } from "./packages/bizsim-pack/src/client/cases.mjs";
const rows = [{ workspace: { path: "/ws" }, row: { path: "/ws/runs/case-sup", phase: "basis", status: "superseded", pending: null, updatedAt: "2026-12-01T00:00:00Z" } }];
console.log("groupCases.closed count:", groupCases(rows, "").closed.length); // 1
// 而 surfaces/cases.mjs filterItems(..., "closed", "") 仅判 item.row.phase !== "closed"，返回 0 项；"active" 返回 1 项。
'
```

## 本该红的检查

`tests/client/` 对 `Cases` 筛选的测试仅构造了 `phase: 'closed'` 的已关闭案件，未包含 `status: 'superseded'` 但 `phase !== 'closed'` 的案件。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Cases 列表分组、预览详情及右侧文档操作栏必须与运行目录命名规则、终态生命周期及会话资源地址契约保持一致。
- 同组: BUG-456

## 修好判据

- 永久回归: tests/contracts/cockpit-cases-client.spec.mjs :: Cases filterTabs classify status=superseded under closed rather than active
- 边界保持绿色: `pending` 案件仍归 `needsYou`，正常未结案归 `active`，`phase === 'closed'` 归 `closed`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="Cases filterTabs classify status=superseded under closed rather than active" tests/contracts/cockpit-cases-client.spec.mjs` -> AssertionError (`status=superseded must not appear under Active filter`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-457`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/cases.mjs b/packages/bizsim-pack/src/client/surfaces/cases.mjs
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -134,8 +134,8 @@ function filterItems(items, filter, query) {
   var q = String(query || '').trim().toLowerCase();
   return items.filter(function (item) {
     if (filter === 'needsYou' && !item.row.pending) return false;
-    if (filter === 'active' && (isClosedCaseRow(item.row) || item.row.pending)) return false;
-    if (filter === 'closed' && !isClosedCaseRow(item.row)) return false;
+    if (filter === 'active' && (item.row.phase === 'closed' || item.row.pending)) return false;
+    if (filter === 'closed' && item.row.phase !== 'closed') return false;
     if (!q) return true;
     var hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase();
     return hay.indexOf(q) >= 0;
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cases-hub-and-doc-actions/`
- Code: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`
- Tests: `tests/contracts/cockpit-cases-client.spec.mjs`
