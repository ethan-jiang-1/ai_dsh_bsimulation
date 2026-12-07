---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-cases-viewer-lifecycle-and-honesty
fix: fix-cases-viewer-lifecycle-and-honesty
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-621-unlinked-cases-open-leaks-orphan-viewers-and-skips-lock RED then GREEN; archived with fix-cases-viewer-lifecycle-and-honesty
---

# BUG-621: Opening unlinked cases from Cases uses bind mode, leaking orphan blank viewers and skipping instant lock

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中从「案件」（Cases Hub）连续打开两个未关联会话（`session: 'unlinked'`）的历史案件时，磁盘状态与宿主日志同时暴露三项缺陷：
1. `storages/workspace.json` 中 `activeWorkspaceSessionIds` 每次点击都永久泄漏一个新的空白会话，`archivedSessionIds` 为空，旧只读查看器从未被回收；
2. 打开瞬间未立即标记 `markViewSession(sessionId, true)`，在 `workingDirectory` 投影到达前存在输入框解锁与 `QuickstartDock` 闪现的竞态窗口；
3. 宿主 `bizsim-host.jsonl` 每次都记录 `session.link.pending` 警告（`installSessionLink` 试图将新建空白只读查看器错误绑定为历史未关联案件的永久 owner）。

违反 `openspec/specs/cockpit/ui/spec.md`「Case session binding, viewer retirement, and new-case entry stay isolated」（「Opening a case SHALL reuse a live non-blank linked session or open a transient read-only viewer, retiring prior blank viewers without disturbing owners」）。

## 根因

`packages/bizsim-pack/src/client/surfaces/cases.mjs:298` 调用 `openSelected` 时传入 `{ view: item.row.session === 'linked', ... }`。当案件为 `unlinked` 时 `view` 变为 `false`，导致 `packages/bizsim-pack/src/client/surfaces/actions.mjs:115` 将 `mode` 设为 `'bind'` 而非 `'view'`：
- 跳过了 `actions.mjs:150` 的 `candidates` 发送与 `host/workspace.mjs:427` 的 `retirePriorViewers`；
- 跳过了 `actions.mjs:159` 的即时 `markViewSession(sessionId, true)`；
- 使宿主把只读查看器当成新 owner 绑定处理。

事实上，从 Cases 打开案件时，`openCase` 已经优先复用存活的非空 `linked` 会话；凡是进入新建空白会话分支的打开操作（无论原案件 `linked` 还是 `unlinked`），本质上都是瞬态只读查看器，必须始终传 `view: true`。

- Boundary：若案件存在存活的非空 `linked` 会话，`openCase` 仍优先直接切回该会话而不创建查看器、不归档 owner；新创建的查看器打开另一个案件时，前一个空白查看器必须被回收进 `archivedSessionIds`。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在含 2 个未关联历史案件的工作区启动 DSH `0.2.2` Web UI；
2. 打开「案件」→ 点击打开第 1 个未关联案件 → 返回「案件」→ 点击打开第 2 个未关联案件；
3. 检查 `storages/workspace.json`：`sessionIds` 增长 2 个未回收的空白会话且 `archivedSessionIds: []`。

## 本该红的检查

`tests/contracts/cockpit-cases-client.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts` 仅验证了 `linked` 案件与显式 `{ view: true }` 调用的回收逻辑，未验证从 `Cases` 组件点击 `unlinked` 案件打开时是否传递 `view: true`（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 与只读历史案件的会话生命周期、被动元信息、空态/键盘交互与进度文案必须一致且诚实
- 同组: BUG-622, BUG-623, BUG-624

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `Cases always opens unlinked cases in view mode so prior blank viewers retire and composer locks immediately`
- Boundary：打开存活非空 `linked` 案件仍直接复用原会话；打开 `unlinked` 案件与打开已死亡 `linked` 案件一致，均以 `view: true` 触发查看器回收与即时锁定。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="Cases always opens unlinked" tests/contracts/cockpit-cases-client.spec.mjs` -> FAIL (`AssertionError: opening an unlinked case from Cases must pass view: true; false !== true`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-cases-client.spec.mjs` -> PASS (27/27)
- 变异: `pnpm backlog:prove-red BUG-621-unlinked-cases-open-leaks-orphan-viewers-and-skips-lock`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/cases.mjs b/packages/bizsim-pack/src/client/surfaces/cases.mjs
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -304,7 +295,7 @@ export function Cases(props) {
   var groups = groupCases(filtered, boundRun);
   var openItem = function (item, openDoc) {
     if (!item || item.row.error) return;
-    openSelected(item.workspace.workspaceId, item.row.path, { view: true, workspacePath: item.workspace.path, sessionId: item.row.sessionId || undefined, openDoc: openDoc });
+    openSelected(item.workspace.workspaceId, item.row.path, { view: item.row.session === 'linked', workspacePath: item.workspace.path, sessionId: item.row.sessionId || undefined, openDoc: openDoc });
   };
   var anyOpening = opening.id !== null;
   var showWorkspace = joined.workspaceCount > 1;
```

## 修复关联

- change: `fix-cases-viewer-lifecycle-and-honesty`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`
