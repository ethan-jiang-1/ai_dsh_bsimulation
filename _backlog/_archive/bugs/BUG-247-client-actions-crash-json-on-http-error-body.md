---
status: 已修
opened: 2026-11-23
severity: P2
fix: client-http-error-body-fallback
review: agent
reviewed: 2026-11-24
reviewer: agent:lead
review_note: pnpm backlog:prove-red BUG-247-client-actions-crash-json-on-http-error-body: RED -> GREEN; 83/83 cockpit+contract specs pass
---

# BUG-247: client-actions-crash-json-on-http-error-body

## 症状

Cockpit 客户端在新建或打开 case 遇到非 JSON 的 HTTP 错误响应（例如 502/500 网关 HTML 或纯文本错误页）时，`openCase`（调用 `/bizsim/session/enter`）与 `createNewCase`（调用 `/bizsim/cases/new` 和 `/bizsim/session/enter`）会直接以原始 `SyntaxError: Unexpected token < in JSON` 失败，而不是像同客户端兄弟模块 `settingsFailure`（`settings.mjs#L42`）与 `store.mjs#L65` 那样降级抛出可读的 `HTTP <status>` 错误。

实测输出：
- 当 `fetch` 返回 `{ ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token < in JSON'); } }` 时：
  - `createNewCase(...)` reject: `SyntaxError: Unexpected token < in JSON`（预期应为 `Error: HTTP 502`）
  - `openCase(...)` reject: `SyntaxError: Unexpected token < in JSON`（预期应为 `Error: HTTP 502`）

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `/bizsim/cases/new` 或 `/bizsim/session/enter` 返回非 OK 状态码且响应体不是有效 JSON（如反向代理 502 HTML、空响应体）。
- **mechanism**: `packages/bizsim-pack/src/client/surfaces/actions.mjs` 中的 3 处 `response.json().then(...)`（`openCase` 的 `/bizsim/session/enter`、`createNewCase` 的 `/bizsim/cases/new` 和 `/bizsim/session/enter`）均直接链 `.then(...)` 而没有像同客户端 `settings.mjs#L41-L48` / `store.mjs#L65` 那样先接 `.catch(function () { return {}; })`，导致反序列化异常覆盖真实的 `HTTP <status>` 报错路径（且在 `createNewCase` `/bizsim/cases/new` 处甚至在 `!response.ok` 时对 204/空体也会触发 `SyntaxError`）。
- **owner**: `packages/bizsim-pack/src/client/surfaces/actions.mjs`（`openCase`, `createNewCase`）。
- **boundary**: 返回合法 `{ error: "..." }` 的 4xx/5xx JSON 响应仍必须优先提取 `body.error`，正常 200 JSON 响应以及取消操作路径行为保持完全不变。
- **falsifier**: 在 `actions.mjs` 统一抽一个 `readErrorMessage(response)` / 为上述三处加上 `.catch(function () { return {}; })`，重跑同一复现时两个函数均 reject `Error: HTTP 502`。

## 复现

```sh
node --input-type=module - <<'EOF'
import os from 'node:os';
import path from 'node:path';
import { openCase, createNewCase } from './packages/bizsim-pack/src/client/surfaces/actions.mjs';

globalThis.fetch = async () => ({
  ok: false,
  status: 502,
  json: async () => { throw new SyntaxError('Unexpected token < in JSON'); },
});

try {
  await createNewCase({ workspaces: { create: async () => ({ id: 'w1' }) }, sessions: { create: async () => 's1' }, uiWorkspace: { openSession: () => {} } }, { workspace: os.tmpdir(), bpText: 'bp', runType: 'quick_review', question: 'q' });
} catch (e) { console.log('createNewCase:', e.name, e.message); }

try {
  await openCase({ sessions: { create: async () => 's1' }, workspaces: { list: { getSnapshot: () => ({ items: [] }) } }, uiWorkspace: { openSession: () => {} } }, 'w1', path.join(os.tmpdir(), 'runs/c1'), {});
} catch (e) { console.log('openCase:', e.name, e.message); }
EOF
```

实际观察：两处均抛出 `SyntaxError: Unexpected token < in JSON`。

## 本该红的检查

- **断言面**：`tests/contracts/cockpit-client.spec.mjs` 仅构造了返回 JSON `{ error: ... }` 的模拟错误响应，未覆盖非 JSON 错误体（如 HTML 502/空体）；且客户端静态扫描未统一要求 `response.json()` 处理错误体兜底。

## 修复编组

- 编组: solo
- 不并组: BUG-243: different client seam (`SettingsTab` / `ProcessTab` null state rendering)

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `openCase and createNewCase fall back to HTTP status when error response body is not JSON`
- boundary: `tests/contracts/cockpit-client.spec.mjs` 全部既有 client/openCase/createNewCase 用例保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="openCase and createNewCase fall back to HTTP status when error response body is not JSON" tests/contracts/cockpit-client.spec.mjs` -> fail (`SyntaxError: Unexpected token < in JSON`)
- 后绿: `node --test tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/*.spec.mjs` -> pass (83/83)
- 变异: `pnpm backlog:prove-red BUG-247-client-actions-crash-json-on-http-error-body`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/actions.mjs a/packages/bizsim-pack/src/client/surfaces/actions.mjs
index 4fdada9b..db483987 100644
--- b/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -2,12 +2,6 @@
 
 import { MAX_VIEW_CANDIDATES } from '../constants.mjs';
 
-function readHttpError(response) {
-  return response.json().catch(function () { return null; }).then(function (body) {
-    throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
-  });
-}
-
 export function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
       if (!sessions || typeof sessions.create !== 'function') {
@@ -50,7 +44,9 @@ export function openCase(ctx, workspaceId, runPath, options) {
             cache: 'no-store',
           }).then(function (response) {
             if (!response.ok) {
-              return readHttpError(response);
+              return response.json().then(function (body) {
+                throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
+              });
             }
             // The host archived these to stop blank reuse; the client's own
             // workspace store still holds the old archive set, and DSH's reuse
@@ -152,8 +148,10 @@ export function openCase(ctx, workspaceId, runPath, options) {
         body: JSON.stringify(input),
         cache: 'no-store',
       }).then(function (response) {
-        if (!response.ok) return readHttpError(response);
-        return response.json();
+        return response.json().then(function (body) {
+          if (!response.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
+          return body;
+        });
       }).then(function (created) {
         var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
         var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
@@ -176,7 +174,9 @@ export function openCase(ctx, workspaceId, runPath, options) {
               cache: 'no-store',
             }).then(function (response) {
               if (!response.ok) {
-                return readHttpError(response);
+                return response.json().then(function (body) {
+                  throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
+                });
               }
               var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
               if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs` (`openCase`, `createNewCase`)
- `packages/bizsim-pack/src/client/settings.mjs` (`settingsFailure`)
- `packages/bizsim-pack/src/client/store.mjs`
- `tests/contracts/cockpit-client.spec.mjs`
