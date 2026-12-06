---
status: 已修
opened: 2026-12-06
severity: P1
fix: cockpit-ui-022-intake-and-expert-hardening
family: cockpit-ui-input-subagent-guards
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-602-expert-tool-card-short-name-fallback RED then GREEN; 14/14 whole-client + dom-replay PASS
---

# BUG-602: ExpertToolCard leaks unresolved 0.2.2 short name into subagentchat URI and skips useProjection

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（`Live Expert Room renders role-specific subagent tool views`）要求 `ExpertToolCard` 安全提供子会话跳转；上游 `vendor/dsh/packages/client/ui-subagent/src/client/sidebar-chat/index.tsx`（`parseSubagentChatAddress` / `subagentChatResourceProvider`）要求 `dsh-resource://subagentchat/session/<child>?parent=<parent>&mode=<mode>` 携带真实子 `SessionId`（UUID）且 `mode` 仅限 `one-shot | continuable | unknown`。在 DSH `0.2.2` 中，`@deepseek-ai/dsh-tool-subagent` 不再返回 UUID，而是返回短名（`started subagent analyst-1` + `meta: { kind: 'activation', name: 'analyst-1' }`）。
- **实际表现**：
  1. 当活跃会话通过 `useProjection('subagentCatalog')` 持有目录、但 `useSessions` 的 `projectionsBySession[sessionId]` 尚未水合（例如冷会话或用户尚未点开顶部 lineage 菜单触发 `refreshProjections`）时，`ExpertToolCard` 忽略 `useProjection('subagentCatalog')`，无法解析真实 UUID。
  2. 当 `subagentCatalog` 查不到对应条目时，`ExpertToolCard` 仍把短名 `analyst-1` 直接当作 `resolvedId` 回退，保持「查看完整推理过程」按钮可点，点击后调用 `openResource('dsh-resource://subagentchat/session/analyst-1?parent=session-...&mode=continuable')`，导致侧栏尝试 `sessions.retain('analyst-1')` 失败。
  3. 当目录条目的 `mode === 'external'` 时，`ExpertToolCard` 未屏蔽跳转，拼出 `mode=external` 的非法 `subagentchat` 地址（上游 `parseSubagentChatAddress` 直接拒绝）。
  4. `extractSubagentRef` 未读取历史 `block.meta.subagentId` 字段。

## 根因

- **Trigger**：DSH `0.2.2` 下的 `analyst`/`critic`/`panelist`/`validator` 工具结果块返回短名（`meta.name` / `started subagent <name>`），而 `useSessions(state => state.projectionsBySession[sessionId])` 尚未加载目录或目录条目为 `external`。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 中的 `ExpertToolCard` 仅读取 `useSessions` 的 `projectionsBySession[sessionId].values.subagentCatalog`（未读 `props.useProjection('subagentCatalog')`），且在未命中目录条目时无条件执行 `resolvedId = entry?.id || childRef`，把 DSH `0.2.2` 短名原样当作 `SessionId` 拼进 `subagentChatAddress`；同时未排除 `mode === 'external'`。
- **Boundary**：
  - 历史 `0.2.1` 日志中 `childRef` 本身已是 UUID 或 `session-*` 时，即使 `subagentCatalog` 缺失，仍必须允许回退直达子会话（保持历史兼容）。
  - 正常解析到 `continuable` / `one-shot` / `unknown` 目录条目时，点击跳转必须仍打开 `dsh-resource://subagentchat/session/<uuid>?parent=<parent>&mode=<mode>`。
- **Falsifier**：在冷会话（`projectionsBySession` 为空、`useProjection('subagentCatalog')` 有值）和无目录短名（`analyst-1`）两类输入下，分别断言：前者必须解析出 UUID，后者必须隐藏/禁用跳转按钮而不向 `openResource` 传入非 UUID 短名；恢复无条件 `resolvedId = childRef` 时两项断言必红。

## 复现

1. 用 `tests/contracts/cockpit-expert-onboarding.spec.mjs` 的 `ExpertToolCard` 渲染：
   - 输入 `toolName: 'analyst'`, `phase: 'result'`, `sessionId: 'session-parent-1'`, `block: { kind: 'tool-result', meta: { kind: 'activation', name: 'analyst-1' }, content: [{ type: 'text', text: 'started subagent analyst-1' }] }`；
   - 场景 A：`useSessions` 返回 `{ byId: {}, projectionsBySession: {} }`，同时传入 `useProjection` 返回 `[{ id: '550e8400-e29b-41d4-a716-446655440000', name: 'analyst-1', mode: 'continuable' }]` → 观察 `openResource` 被传入 `dsh-resource://subagentchat/session/analyst-1?...` 而非 UUID。
   - 场景 B：`subagentCatalog` 为空 → 观察「查看完整推理过程」按钮仍然渲染并点击传入 `analyst-1`。
   - 场景 C：`subagentCatalog` 命中 `{ id: 'ext-1', name: 'analyst-1', mode: 'external' }` → 观察 `openResource` 被传入非法的 `mode=external`。

## 本该红的检查

- **断言 + 入口缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts` 在 `0.2.2` 迁移中仅覆盖了「`useSessions.projectionsBySession` 恰好已预置 `subagentCatalog`」的顺风路径，未覆盖「`projectionsBySession` 未水合（仅 `useProjection` 就绪）」「短名未解析（防漏发短名 URI）」「`mode: 'external'`」三类负例。

## 修复编组

- 编组: cluster
- 共同契约: BizSim client surfaces (`ExpertToolCard` and `QuickstartDock`) resolve DSH 0.2.2 session projections, attachments, and intake controls fail-closed without leaking invalid resource URIs, misclassifying mixed attachments, or hiding single-file upload guidance
- 同组: BUG-602-expert-tool-card-short-name-fallback, BUG-603-quickstart-excel-warn-ignores-narrative-attachments, BUG-606-quickstart-single-file-pdf-ppt-affordance
- 不并组: BUG-604, BUG-605: non-pack test/probe determinism contract
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `ExpertToolCard resolves 0.2.2 short names via useProjection, hides inspect on unresolved short names or external mode, and preserves legacy UUID fallback`
- Boundary：历史 UUID（`started background subagent job <uuid>`）在无目录时继续可打开；`dsh-whole-client.vitest.ts` 保持全绿。

## 红绿证据

- 先红: `pnpm test:client:whole` (`ExpertToolCard resolves 0.2.2 short names via useProjection, hides inspect on unresolved short names or external mode, and preserves legacy UUID fallback`) -> FAIL (`Received ["dsh-resource://subagentchat/session/analyst-1?parent=session-parent-1&mode=continuable"]` instead of UUID)
- 后绿: 同一命令 -> PASS (`14/14 passed`)
- 变异: `pnpm backlog:prove-red BUG-602-expert-tool-card-short-name-fallback`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -54,33 +54,22 @@ export function parseToolCallArgs(block) {
   }
 }
 
-function extractSubagentReceipt(block) {
+export function extractSubagentRef(block) {
   if (!block || typeof block !== 'object') return null;
-  if (block.meta && typeof block.meta.subagentId === 'string' && block.meta.subagentId.trim()) {
-    return { ref: block.meta.subagentId.trim(), kind: 'id' };
-  }
   if (block.meta && typeof block.meta.name === 'string' && block.meta.name.trim()) {
-    return { ref: block.meta.name.trim(), kind: 'name' };
+    return block.meta.name.trim();
   }
   if (!Array.isArray(block.content)) return null;
   for (var i = 0; i < block.content.length; i += 1) {
     var item = block.content[i];
     if (item && item.type === 'text' && typeof item.text === 'string') {
-      var trimmed = item.text.trim();
-      var legacyMatch = trimmed.match(/^started background subagent job (\S+)$/);
-      if (legacyMatch && legacyMatch[1]) return { ref: legacyMatch[1], kind: 'id' };
-      var namedMatch = trimmed.match(/^started subagent (\S+)$/);
-      if (namedMatch && namedMatch[1]) return { ref: namedMatch[1], kind: 'name' };
+      var m = item.text.trim().match(/^started (?:background subagent job|subagent) (\S+)$/);
+      if (m && m[1]) return m[1];
     }
   }
   return null;
 }
 
-export function extractSubagentRef(block) {
-  var receipt = extractSubagentReceipt(block);
-  return receipt ? receipt.ref : null;
-}
-
 /** Backwards-compatible alias kept for existing callers and contract tests. */
 export var extractSubagentId = extractSubagentRef;
 
@@ -207,49 +196,25 @@ export function ExpertToolCard(props) {
   var block = props.block || {};
   var phase = props.phase || ('kind' in block ? 'result' : (block.phase === 'preparing' ? 'preparing' : 'start'));
   var args = parseToolCallArgs(block);
-  var receipt = phase === 'result' ? extractSubagentReceipt(block) : null;
-  var childRef = receipt ? receipt.ref : null;
-  var hasExplicitShortName = Boolean(block.meta && typeof block.meta.name === 'string' && block.meta.name.trim());
-  var hasRuntimeHooks = typeof props.useSessions === 'function' || typeof props.useProjection === 'function';
-  var liveCatalog = typeof props.useProjection === 'function'
-    ? props.useProjection('subagentCatalog')
-    : undefined;
-  var resolveFromCatalog = function (catalog, byId) {
-    var entry = childRef && Array.isArray(catalog)
-      ? catalog.find(function (item) {
-        return item && (item.id === childRef || (typeof item.name === 'string' && item.name === childRef));
-      }) || null
-      : null;
-    var isExternal = Boolean(entry && entry.mode === 'external');
-    if (isExternal) return { child: null, resolvedId: null, catalogMode: entry.mode };
-    if (entry && typeof entry.id === 'string' && entry.id) {
-      return { child: byId ? (byId[entry.id] || null) : null, resolvedId: entry.id, catalogMode: entry.mode };
-    }
-    var knownById = Boolean(childRef && byId && byId[childRef]);
-    var allowDirectFallback = !hasExplicitShortName && (
-      (receipt && receipt.kind === 'id')
-      || knownById
-      || !hasRuntimeHooks
-    );
-    var resolvedId = allowDirectFallback ? childRef : null;
-    return {
-      child: resolvedId && byId ? (byId[resolvedId] || null) : null,
-      resolvedId: resolvedId,
-      catalogMode: null,
-    };
-  };
+  var childRef = phase === 'result' ? extractSubagentRef(block) : null;
   var sessionInfo = typeof props.useSessions === 'function'
     ? props.useSessions(function (state) {
-      var sessionsCatalog = props.sessionId && state && state.projectionsBySession
+      var catalog = props.sessionId && state && state.projectionsBySession
         && state.projectionsBySession[props.sessionId]
         && state.projectionsBySession[props.sessionId].values
         ? state.projectionsBySession[props.sessionId].values.subagentCatalog
         : null;
-      var catalog = Array.isArray(liveCatalog) && liveCatalog.length > 0 ? liveCatalog : sessionsCatalog;
-      return resolveFromCatalog(catalog, state && state.byId ? state.byId : null);
+      var entry = childRef && Array.isArray(catalog)
+        ? catalog.find(function (item) {
+          return item && (item.id === childRef || (typeof item.name === 'string' && item.name === childRef));
+        }) || null
+        : null;
+      var resolvedId = (entry && typeof entry.id === 'string' && entry.id) ? entry.id : childRef;
+      var child = resolvedId && state && state.byId ? state.byId[resolvedId] : null;
+      return { child: child, resolvedId: resolvedId, catalogMode: entry ? entry.mode : null };
     })
-    : resolveFromCatalog(Array.isArray(liveCatalog) ? liveCatalog : null, null);
-  var childId = sessionInfo ? sessionInfo.resolvedId : null;
+    : null;
+  var childId = (sessionInfo && sessionInfo.resolvedId) || childRef;
   var childSession = sessionInfo && sessionInfo.child;
   var childStatus = typeof props.useSessionStatus === 'function'
     ? props.useSessionStatus(function (statuses) {
```

## 修复关联

- change: `cockpit-ui-022-intake-and-expert-hardening`
- 落地路径：`packages/bizsim-pack/src/client/surfaces/tool-views.mjs`、`packages/bizsim-pack/client/client.js`、`tests/contracts/dsh-whole-client.vitest.ts`
- 同类扫描：已核查 `packages/bizsim-pack/src/client/surfaces/process.mjs`（`subagentChatAddress` 仅消费服务端已解析 UUID 且已过滤 `external`）。
