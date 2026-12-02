---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-connection-strict-proxy
review: agent
reviewed: 2026-12-03
reviewer: subagent:79a8446a-e948-43d0-aee2-2ac20b033056
review_note: independent review PASS; backlog:prove-red BUG-368-write-routes-400-uninjected-connection RED then GREEN
---

# BUG-368: All 4 /bizsim/* write routes return empty HTTP 400 on real Cordis proxy because connection is not injected (regression from 35f39b94)

> **【强烈建议分诊为 P0 回归 · C1 与 C5 独立交叉实证】** 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）与 C5（`runtime/explore/c5-r2-2026-12-02/`）双线独立命中。

## 症状

提交 `35f39b94`（`cockpit-route-authorization` / BUG-339 修复）合入后，在真实 DSH Web 宿主（严格 Cordis 代理）上，**全部 4 条已鉴权的 `/bizsim/*` 写路由均返回空响应体 `HTTP 400 Bad Request`**：
- `POST /bizsim/session/enter` → `HTTP 400`（空 body）
- `POST /bizsim/run-settings` → `HTTP 400`（空 body）
- `POST /bizsim/cases/new` → `HTTP 400`（空 body）
- `POST /bizsim/workspace/default` → `HTTP 400`（空 body）

真实浏览器启动页即触发 2 次 `POST /bizsim/run-settings -> HTTP 400`；在 Cases 页点击任意健康案件的「打开」按钮，UI 弹出 **`打开失败: HTTP 400`** 且完全无法进入会话。

真实宿主日志铁证（`runtime/explore/c1-r2-2026-12-02/evidence/host-log-connection-inject-error.jsonl`）：

```json
{"ts":"2026-12-02T16:08:42.941Z","level":"warn","name":"web-server","message":"{\"name\":\"Error\",\"message\":\"cannot get property \\\"connection\\\" without inject\"}"}
```

预期行为出处：`openspec/specs/cockpit/ui/spec.md`、`openspec/specs/cockpit/projection/spec.md`、`CHARTER.md` §11（不得用假 JS `ctx` 替代真实 Cordis 运行时）。

## 根因

- **trigger**：在真实 DSH Web 宿主（Cordis 严格代理 `ReflectService.handler`）上，通过 `apply(ctx)` 中的 `ctx.inject(['webServer'], ...)` 注册 8 条 `/bizsim/*` 路由后，任何请求访问 4 条写路由（`POST /bizsim/run-settings`、`POST /bizsim/cases/new`、`POST /bizsim/workspace/default`、`POST /bizsim/session/enter`）。
- **mechanism**：`packages/bizsim-pack/src/index.js` 只对路由子上下文注入了 `['webServer']`（以保留仅挂 `webServer` 时 8 条路由正常注册的生命周期契约）；但 `packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal` 先执行属性访问 `ctx?.connection` 再回退 `ctx.get('connection')`。在真实 Cordis 严格代理上，读取未注入属性 `ctx.connection` 同步抛出 `Error: cannot get property "connection" without inject`（`vendor/dsh/vendor/cordis/src/reflect.ts`），根本走不到 `ctx.get('connection')`（Cordis 官方无 `inject` 要求读取活跃服务的 API），异常冒泡到 DSH `webServer` 被转为无响应体 `HTTP 400`。同时，若宿主根本未提供 `connection` 服务，`ctx?.connection` 同样抛异常而非 fail-closed 返回 `401`。
- **owner**：`packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal`（已普查全仓 `src/cockpit/` 与 `src/host/`，其余可选服务访问如 `agents`、`workingDirectory`、`dshHomePath`、`workspaceRegistry`、`sessions` 均已走 `ctx?.get?.(...)`）。
- **boundary**：
  - 4 条只读路由（`/bizsim/projection`、`/bizsim/final`、`/bizsim/cases`、`GET /bizsim/run-settings`、`GET /bizsim/workspace`）不受影响；
  - 仅挂载 `webServer`（无 `connection`）的 Cordis 组合（如 `tests/contracts/dsh-plugin-lifecycle.spec.mjs`）仍可注册全部 8 条路由，写路由 fail-closed 返回 `401` JSON 而非抛异常；
  - 传入纯对象 fake `ctx`（无 `get` 或 `get('connection')` 返回 `undefined` 但挂了 `ctx.connection`）的单测夹具仍正常读取 `ctx.connection`。
- **falsifier**：反向补丁将 `callerRefusal` 恢复为先读 `ctx?.connection` 后 `ctx.get('connection')`，真实 Cordis Loader 组合测试立即抛出 `cannot get property "connection" without inject` 变红。

## 复现

```sh
node --test --test-name-pattern="real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy" tests/contracts/dsh-loader-composition.spec.mjs
```

在未修复的 HEAD（`5a025cf4`）上，通过真实 Cordis `Context` + `Loader` 挂载 `dsh-bizsim-pack` 与 `webServer` + `connection` 并调用 4 条写路由，handler 同步抛出 `Error: cannot get property "connection" without inject`（在真实 DSH Web 宿主中被转为无 body `HTTP 400`）。

## 本该红的检查

- **entry**：`cockpit-route-authorization` 全部单测仅使用手写假 JS 对象 `ctx`（`{ connection: ... }`），绕过了真实 Cordis 严格代理；`tests/contracts/dsh-loader-composition.spec.mjs` 未挂载 `webServer` + `connection` 并调用写路由（与历史 `BUG-321` 同构）。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract (cockpit write route caller check on real Cordis strict proxy)
- 同组: none
- 不并组: BUG-398-credentials-enabled-config-ignored-by-host-inheritance (different host-boundary config key contract); BUG-376/378 (DSH v4 session event trace contract)

## 修好判据

- 永久回归: tests/contracts/dsh-loader-composition.spec.mjs :: real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy
- 边界保持绿：仅挂 `webServer` 无 `connection` 时 8 条路由仍注册且写路由 fail-closed 返回 `401` JSON；`tests/lib/cockpit/routes-adversarial.spec.mjs` 与 `tests/contracts/dsh-plugin-lifecycle.spec.mjs` 全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy" tests/contracts/dsh-loader-composition.spec.mjs` -> FAIL (`Error: cannot get property "connection" without inject` at `packages/bizsim-pack/src/cockpit/routes.mjs:424:25`)
- 后绿: 同一命令 -> pass (1/1, 67ms); `tests/contracts/dsh-loader-composition.spec.mjs` + `tests/lib/cockpit/routes-adversarial.spec.mjs` + `tests/contracts/dsh-plugin-lifecycle.spec.mjs` 18/18 pass
- 变异: `pnpm backlog:prove-red BUG-368-write-routes-400-uninjected-connection`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -421,18 +421,8 @@ function parseRouteErrorPayload(payload) {
  * @returns {number | undefined} the status to refuse with, or undefined to proceed
  */
 function callerRefusal(ctx, req) {
-  // Real Cordis contexts are strict proxies: `ctx.get('connection')` reads the
-  // active service without requiring `inject: ['connection']`, so routes stay
-  // mountable in webServer-only compositions while still honoring live auth.
-  let connection = typeof ctx?.get === 'function' ? ctx.get('connection') : undefined;
-  if (connection === undefined) {
-    try {
-      connection = ctx?.connection;
-    } catch {
-      // Strict Cordis proxy throws on uninjected property access; fail closed as 401 below.
-      connection = undefined;
-    }
-  }
+  const connection = ctx?.connection
+    ?? (typeof ctx?.get === 'function' ? ctx.get('connection') : undefined);
   // No service, or a service that cannot answer, authenticates nobody: a write is
   // refused rather than served. The host's contract is `401 | 403 | undefined`.
   if (!connection || typeof connection.requestRejection !== 'function') return 401;
```

## 修复关联

- 修复 change：`cockpit-connection-strict-proxy`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/routes.mjs::callerRefusal`
- 回归测试：`tests/contracts/dsh-loader-composition.spec.mjs :: real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy`
- 普查同构点：全仓 `packages/bizsim-pack/src/cockpit/` 与 `packages/bizsim-pack/src/host/` 其余可选服务读取（`agents`、`workingDirectory`、`dshHomePath`、`workspaceRegistry`、`sessions`）均已使用 `ctx?.get?.(...)`；仅 `callerRefusal` 存在先读未注入属性的问题。
- 删掉了哪份事实副本或调用者义务：删掉了 `callerRefusal` 对 `ctx.connection` 直接属性读取的隐式 `inject` 假设，统一使用 Cordis `ctx.get('connection')` 并把真实 Cordis 严格代理纳入 `dsh-loader-composition.spec.mjs`。
- 引入提交：`35f39b94`（BUG-339 / `cockpit-route-authorization`）
