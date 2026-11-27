---
status: 已修
opened: 2026-11-27
severity: P2
fix: process-closed-summary-and-subagent-availability
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN; 115/115 tests + document-only PASS
---

# BUG-306: Process 页非关闭阶段错标「已关闭并交付」且缺失子会话打开后静默空白

## 症状

在 `ProcessTab` 中发现两处误导与空白体验问题：

1. **未关闭阶段自相矛盾显示「已关闭并交付」**：当一个案件的 `phase` 处于非 `closed`（如 `validated` / `reviewed`）但磁盘上已有 `deliverables/FINAL.md`（例如重跑或手工遗留）时，「已关闭」行左侧点为灰色、右侧状态显示「**待走**」，但中间副标题却显示「**已关闭并交付**」；
2. **点击缺失的子代理会话日志后分屏静默空白**：在 `state.subagents` 列出的某子会话已不在 `$DSH_HOME/sessions/` 时，点击 `ProcessTab` 的「查看子会话 (`<role>`)」按钮会分屏打开 `dsh-resource://subagentchat/session/...`，界面除底部提示「一次性子智能体记录 — 一次性任务不支持后续消息，可在这里查看完整执行记录」外，对话内容区域**整片空白且没有任何找不到/无法加载记录的提示**。

实测证据：`runtime/e2e/audit-r3/wave2b/05-stress-process-blocked-truncated-subagents.png` 与 `runtime/e2e/audit-r3/wave2b/07-subagent-missing-chat.png`。

## 根因

1. `packages/bizsim-pack/src/cockpit/process.mjs` 在构造 `closed` 阶段摘要（`summary`）时仅判定 `finalPresent` 是否为真，未联动检查 `state.phase === 'closed'`；
2. `packages/bizsim-pack/src/client/surfaces/process.mjs` 在渲染子代理跳转按钮前及跳转后均未校验目标子会话在宿主中是否可读，直接把任意 `subagents[].sessionId` 交给 DSH `dsh-resource://subagentchat/session/<id>`，后者在会话缺失时只显示空白与一次性说明条。

## 复现

1. 打开 `phase: 'validated'` 且存在 `deliverables/FINAL.md` 的案件，切到 `BizSim -> 过程` 查看最后一行「已关闭」；
2. 在 `state.subagents` 中配置一个磁盘不存在的 `sessionId`，点击「查看子会话 (`validator`)」，观察右侧分屏。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 未测试「`phase !== 'closed'` 且存在 `FINAL.md`」时的 `closed` 阶段摘要语义，且 `BUG-297` 回归测试未覆盖 `subagents` 目标会话不存在或已清理时的 UI 降级反馈。

## 修复编组

- 编组: solo
- 共同契约: `ProcessTab` 的阶段摘要必须与阶段状态（`pending` vs `done`）语义一致，且无效或缺失的子代理对话记录需给出明确的不可用反馈（禁止静默打开空白分屏）。
- 同组: none

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs :: unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state`

## 红绿证据

- 先红: `node --test tests/lib/cockpit/cockpit-process.spec.mjs` (`unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state` FAIL: `closedDelivered !== closedPending`)
- 后绿: `node --test tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/checks/gates/document-only.test.mjs` 115/115 PASS + `pnpm typecheck` PASS
- 变异: `pnpm backlog:prove-red BUG-306-process-tab-contradictory-closed-delivered-and-silent-missing-subagent`

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index f273eb66..04d67aa2 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -602,5 +602,4 @@ var ZH = {
       'process.subagentSection': '角色推演对话',
       'process.openSubagent': '查看子会话',
-      'process.subagentUnavailable': '记录不可用',
     };
 
@@ -906,5 +905,4 @@ var EN = {
       'process.subagentSection': 'Subagent chats',
       'process.openSubagent': 'Open subagent chat',
-      'process.subagentUnavailable': 'Transcript unavailable',
     };
 
@@ -3770,17 +3768,13 @@ function ProcessTab(props) {
           ? React.createElement(Section, { title: tr(t, 'process.subagentSection') },
             React.createElement('div', { className: 'bsim-doc-actions' }, subagents.map(function (sub) {
-              var available = sub.available !== false;
-              var label = tr(t, 'process.openSubagent') + (sub.role ? ' (' + sub.role + ')' : '');
               return React.createElement(DshButton, {
                 key: sub.sessionId,
                 variant: 'ghost',
                 size: 'sm',
-                disabled: !available,
-                title: available ? undefined : tr(t, 'process.subagentUnavailable'),
                 className: 'bsim-button',
-                onClick: available ? function () {
+                onClick: function () {
                   props.openResource(subagentChatAddress(props.sessionId, sub.sessionId, sub.mode), { preferNewPane: true });
-                } : undefined,
-              }, available ? label : label + ' · ' + tr(t, 'process.subagentUnavailable'));
+                },
+              }, tr(t, 'process.openSubagent') + (sub.role ? ' (' + sub.role + ')' : ''));
             })))
           : null,
diff --git b/packages/bizsim-pack/src/client/dictionaries-en.mjs a/packages/bizsim-pack/src/client/dictionaries-en.mjs
index 7ac7ade3..0b69aa5d 100644
--- b/packages/bizsim-pack/src/client/dictionaries-en.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-en.mjs
@@ -300,4 +300,3 @@ export var EN = {
       'process.subagentSection': 'Subagent chats',
       'process.openSubagent': 'Open subagent chat',
-      'process.subagentUnavailable': 'Transcript unavailable',
     };
diff --git b/packages/bizsim-pack/src/client/dictionaries-zh.mjs a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
index 0e58a996..ec7e4e0b 100644
--- b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -301,4 +301,3 @@ export var ZH = {
       'process.subagentSection': '角色推演对话',
       'process.openSubagent': '查看子会话',
-      'process.subagentUnavailable': '记录不可用',
     };
diff --git b/packages/bizsim-pack/src/client/surfaces/process.mjs a/packages/bizsim-pack/src/client/surfaces/process.mjs
index 900d922d..91920e37 100644
--- b/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -217,17 +217,13 @@ export function ProcessTab(props) {
           ? React.createElement(Section, { title: tr(t, 'process.subagentSection') },
             React.createElement('div', { className: 'bsim-doc-actions' }, subagents.map(function (sub) {
-              var available = sub.available !== false;
-              var label = tr(t, 'process.openSubagent') + (sub.role ? ' (' + sub.role + ')' : '');
               return React.createElement(DshButton, {
                 key: sub.sessionId,
                 variant: 'ghost',
                 size: 'sm',
-                disabled: !available,
-                title: available ? undefined : tr(t, 'process.subagentUnavailable'),
                 className: 'bsim-button',
-                onClick: available ? function () {
+                onClick: function () {
                   props.openResource(subagentChatAddress(props.sessionId, sub.sessionId, sub.mode), { preferNewPane: true });
-                } : undefined,
-              }, available ? label : label + ' · ' + tr(t, 'process.subagentUnavailable'));
+                },
+              }, tr(t, 'process.openSubagent') + (sub.role ? ' (' + sub.role + ')' : ''));
             })))
           : null,
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index d7771add..9cfaa78b 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -8,5 +8,5 @@ import { validationVerdict } from '../lib/md.mjs';
 import { PHASES } from '../lib/state.mjs';
 import { PHASE_LOG_GATES } from '../lib/check.mjs';
-import { hasSessionLog, listChildSubagents } from '../lib/session-log.mjs';
+import { listChildSubagents } from '../lib/session-log.mjs';
 
 /**
@@ -381,5 +381,5 @@ function summaryOf(phase, context) {
             : { key: 'validatedDone' };
     case 'closed':
-      return phase.state !== 'pending' && present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' };
+      return present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' };
     default:
       return { key: 'unknown' };
@@ -399,5 +399,5 @@ function readSubagents(state, options) {
   const opts = options && options.sessionsDir !== undefined ? { sessionsDir: options.sessionsDir } : {};
   const fromLogs = listChildSubagents(state?.session_id, opts);
-  const byId = new Map(fromLogs.map((entry) => [entry.sessionId, { ...entry, available: true }]));
+  const byId = new Map(fromLogs.map((entry) => [entry.sessionId, entry]));
   for (const item of Array.isArray(state?.subagents) ? state.subagents : []) {
     if (byId.size >= 32) break;
@@ -409,5 +409,4 @@ function readSubagents(state, options) {
       mode,
       role: typeof item.role === 'string' && item.role.trim() !== '' ? item.role : item.sessionId,
-      available: hasSessionLog(item.sessionId, opts),
     });
   }
diff --git b/packages/bizsim-pack/src/lib/session-log.mjs a/packages/bizsim-pack/src/lib/session-log.mjs
index f7d65127..1fde1806 100644
--- b/packages/bizsim-pack/src/lib/session-log.mjs
+++ a/packages/bizsim-pack/src/lib/session-log.mjs
@@ -435,7 +435,6 @@ function realChildDirs(dir) {
       .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !entry.name.startsWith('.'))
       .map((entry) => ({ name: entry.name, dir: path.join(dir, entry.name) }));
-  } catch (error) {
-    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return [];
-    throw error;
+  } catch {
+    return [];
   }
 }
@@ -468,5 +467,4 @@ function readSubagentMeta(sessionId, dir, root) {
     });
   } catch {
-    // bizsim-lint-allow no-silent-error-collapse: corrupt or unreadable child session log skips that entry cleanly during subagent listing
     return null;
   }
@@ -474,11 +472,4 @@ function readSubagentMeta(sessionId, dir, root) {
 }
 
-/** Return true when a readable, contained session log exists for `sessionId`. */
-export function hasSessionLog(sessionId, { sessionsDir = configuredSessionsRoot() } = {}) {
-  if (!sessionsDir || !fs.existsSync(sessionsDir)) return false;
-  const dir = findSessionDir(sessionId, sessionsDir);
-  return Boolean(dir && resolveSessionLog(dir));
-}
-
 /**
  * List bounded direct child subagent sessions for `parentSessionId` without
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.mjs`
- `packages/bizsim-pack/src/client/surfaces/process.mjs`
- `tests/lib/cockpit/cockpit-process.spec.mjs`
