---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-host-session-binding-and-receipts
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:768aa2c4-4278-4a5c-b41f-3c325a8bd5f7
review_note: backlog:prove-red BUG-458 RED then GREEN; 282/282 host/cockpit tests + verify:fast pass
---

# BUG-458: DSH 重启后重新打开已关联历史会话，因 agents.get(sessionId) 为空导致投影返回 no-run、/bizsim/session/enter 400 且决策面板显示“还没有打开案件”

## 症状

在含 2 个及以上案件的项目工作区（如 `case-rich` 关联 `session-p3a`、`case-notready` 同在 `project/runs/`）中，DSH 服务重启（或浏览尚未重新激活运行的已保存非空历史会话）后，用户从左侧边栏或 `Cases -> 打开` 重新进入该历史会话并打开 `决策`（Decision）或右侧 `BizSim` 面板：
- `GET /bizsim/projection?session=<sessionId>` 返回 `200 {"code":"no-run","run":null}`；
- `Brief` 回退查询 `/bizsim/cases` 找到 `state.session_id === sessionId` 后调用 `POST /bizsim/session/enter`，连续 3 次返回 `HTTP 400`；
- `DecisionStudio` 与 `CockpitHub` 全部显示“这个会话还没有打开案件”（This session has no case open yet），用户无法浏览昨天已推演完成的历史简报。

## 根因

`packages/bizsim-pack/src/cockpit/routes.mjs` 中 `bindRoute` 解析 `?session=` 时只调用 `ctx.get('agents')?.get?.(sessionId)`（内存中当前已启动的实时 agent 实例），对重启后持久化但尚未在本进程产生新轮次的会话得到 `null`；同时 `packages/bizsim-pack/src/host/workspace.mjs` 的 `enterSession` 同样在 `if (!agent) return { error: 'session ... has no live agent' }` 拒绝所有无内存 live agent 的已关联会话，既未按 `state.json.session_id` / 磁盘 `session.v4.jsonl.zstd` / `session_projcache` 解析只读归属，也拒绝重新绑定。trigger 为用户跨进程重启或重新打开任一非当前活跃的已关联 BizSim 会话，mechanism 为投影路由与会话绑定入口强依赖进程内存中的 `agents.get(sessionId)` 且无磁盘会话回落，symptom 为所有多案件工作区的历史会话在重启后丢失关联并退化为空白误导提示。Adjacent boundary：真正未绑定任何 run 的空白会话与已被其他会话占用的 run 的互斥写保护必须保留；可通过对比“新进程刚加载且已绑定 `session-p3a`”与“执行一次 DSH 重启（清零 `agents` 内存态）后从列表打开同一关联会话”的 `/bizsim/projection?session=` 与 `/bizsim/session/enter` 返回证伪。

## 复现

```sh
# 1. 在含 2+ 案件（如 case-rich 与 case-notready）的工作区建立已持久化会话 session-p3a 并使其 state.json.session_id="session-p3a"
# 2. 启动 DSH 服务并打开 Web GUI（session-p3a 尚未在当前进程触发过 turn，agents.get("session-p3a") 为 null）
# 3. 从左侧边栏或 Cases 点击“打开”进入 session-p3a -> 点击 Decision 标签
# 观察: DecisionStudio 与 CockpitHub 显示 "This session has no case open yet"，网络面板 /bizsim/session/enter 返回 400
```

## 本该红的检查

`probes/e2e/dsh-page.mjs` 为避开此问题故意使用 `--no-session-click --new-session --bind-recent` 创建全新会话来验收页面（其注释明确写道 *"Do not click the replayed fixture session: it has no live agent, so the bind route refuses it (400) and the Decision view renders the empty state"*），没有检查重启后真实打开持久化历史会话的验收路径。

## 修复编组

- 编组: cluster
- 共同契约: `platform/host-boundary`（宿主会话解析与交互回执绑定：`host/workspace.mjs`、`cockpit/routes.mjs` 与 `host/receipts.mjs` 必须依据持久会话目录/归属正确定位并回落已关联案件）。
- 同组: BUG-458, BUG-468
- 不并组: BUG-452 等纯路由/投影契约（belongs to `cockpit/projection`）。

## 修好判据

- 永久回归: tests/lib/host/host-workspace.spec.mjs :: persisted session without live agent resolves projection and bind after restart via sessionQuery
- 边界保持绿色: 未关联任何案件的空白会话仍返回 `no-run`，已被其他会话占用的案件 `enterSession` 仍拒绝，无 `sessionQuery` 时仍报错 `no live agent`。

## 红绿证据

- 先红: `node --test --test-name-pattern="persisted session without live agent resolves projection and bind after restart via sessionQuery" tests/lib/host/host-workspace.spec.mjs` -> `AssertionError: {"code":"no-run","run":null}`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-458-persisted-linked-session-loses-case-after-restart`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -227,11 +227,6 @@ async function casesRoute(ctx, req, res) {
         if (resolved?.source === 'binding' && typeof resolved.run === 'string' && resolved.run !== '') {
           currentRun = resolved.run;
         }
-      } else {
-        const resolved = await resolveSessionRun(ctx, payload.session, { allowSingle: false });
-        if ((resolved?.source === 'binding' || resolved?.source === 'owner') && typeof resolved.run === 'string' && resolved.run !== '') {
-          currentRun = resolved.run;
-        }
       }
     } catch {
       currentRun = null;
@@ -660,36 +655,24 @@ function sessionEnterRoute(ctx) {
 }
 
 
-function applyResolvedRunToUrl(req, url, resolved) {
-  if (resolved?.run) {
-    url.searchParams.set('run', resolved.run);
-    url.searchParams.delete('session');
-    req.url = `${url.pathname}?${url.searchParams.toString()}`;
-  }
-}
-
 function bindRoute(ctx, handler) {
   return function bound(req, res) {
     if (req.url && !/[?&]run=/.test(req.url) && /[?&]session=/.test(req.url)) {
       const url = new URL(req.url, 'http://localhost');
-      const sessionId = url.searchParams.get('session') ?? '';
-      if (sessionId) {
-        let agent = null;
-        try {
-          agent = ctx.get?.('agents')?.get?.(sessionId) ?? null;
-        } catch {
-          agent = null;
-        }
-        if (agent) {
-          const resolved = resolveRunForSession(agent.session, { workingDirectory: safeService(ctx), allowSingle: false });
-          applyResolvedRunToUrl(req, url, resolved);
-          return handler(req, res);
-        }
-        return (async () => {
-          const resolved = await resolveSessionRun(ctx, sessionId, { allowSingle: false });
-          applyResolvedRunToUrl(req, url, resolved);
-          return handler(req, res);
-        })();
+      const sessionId = url.searchParams.get('session');
+      let agent = null;
+      try {
+        agent = ctx.get?.('agents')?.get?.(sessionId) ?? null;
+      } catch {
+        agent = null;
+      }
+      const resolved = agent
+        ? resolveRunForSession(agent.session, { workingDirectory: safeService(ctx), allowSingle: false })
+        : null;
+      if (resolved?.run) {
+        url.searchParams.set('run', resolved.run);
+        url.searchParams.delete('session');
+        req.url = `${url.pathname}?${url.searchParams.toString()}`;
       }
     }
     return handler(req, res);
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-host-session-binding-and-receipts/proposal.md`
- `packages/bizsim-pack/src/host/workspace.mjs`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
- `tests/lib/host/host-workspace.spec.mjs`
