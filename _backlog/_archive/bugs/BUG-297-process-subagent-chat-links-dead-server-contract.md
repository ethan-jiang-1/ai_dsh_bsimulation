---
status: 已修
opened: 2026-11-27
severity: P2
fix: process-subagents-server-client-contract
review: agent
reviewed: 2026-11-27
reviewer: subagent:59403ba6-4b2e-44b6-8076-819052cd495d
review_note: backlog:prove-red RED (not ok 1 - buildProcessDetail and ProcessTab share the exact subagents contract shape) -> GREEN; reviewed by subagent:59403ba6-4b2e-44b6-8076-819052cd495d
---

# BUG-297: ProcessTab 子代理对话跳转依赖 d.subagents/steps 字段但服务端从未下发成死代码

## 症状

在 `ProcessTab` 中设计了「子代理对话」区块（[process.mjs](../../packages/bizsim-pack/src/client/surfaces/process.mjs#L11-L26)），用于让用户点击跳转到只读子代理会话记录（`dsh-resource://subagentchat/session/...`）。但无论实际推演或夹具中在 `state.json` 或步骤数据里如何存在子代理信息，该区块在真实 `ProcessTab` 中永远不会渲染。

## 根因

- **Trigger → Mechanism → Symptom**: 客户端 `packages/bizsim-pack/src/client/surfaces/process.mjs` 中的 `collectSubagents(d)` 从 `/bizsim/projection?...&detail=process` 返回的 `d` 上读取 `d.subagents` 数组以及 `d.steps[].subagentSessionId`。但排查服务端 `packages/bizsim-pack/src/cockpit/process.mjs` 的 `buildProcessDetail(runDir, state)` 可确认，返回体里只有 `{ schema, phases, gates, verdicts, pev, hitl, checks, scope, truncated, errors }`，**既没有 `subagents` 字段也没有 `steps` 字段（阶段字段叫 `phases`）**。全局搜索整个代码库也仅有 `surfaces/process.mjs` 引用了这两个字段，导致整条交互链是服务端未接通的死路径。
- **Adjacent boundaries**: 需核清协议/状态字段实际由哪一步记录子代理会话 ID（若尚未有持久化来源，需定义在 `state.json`/ledger 还是先去掉死路径，不得伪造不存在的 sessionId 致 `subagentchat://` 报错）。
- **Falsifiable observation**: 让真实带子代理跑完一案或夹具写入约定的子代理记录字段，观察 `/bizsim/projection?detail=process` JSON 是否包含非空子代理条目且页面出现并能点击打开 `dsh-resource://subagentchat/session/...`。

## 复现

1. 对任意含子代理信息的 `state.json` 案件发起 `GET /bizsim/projection?run=<run>&detail=process`。
2. 观察响应 JSON 无 `subagents` 且无 `steps`；真机界面中 [runtime/e2e/audit-r2/wave2a/report.json] `B3` 测得 `subBtns: []`。

## 本该红的检查

- 前期测试仅在单元测试里给 `processDocument` 直接喂入手动构造的 mock 对象 `{ subagents: [...] }`，从未将真实服务端 `buildProcessDetail(runDir, state)` 的输出端到端串联进 `processDocument` 校验契约一致性。

## 修复编组

- 编组: solo
- 不并组: 属于服务端 `buildProcessDetail` 与客户端 `ProcessTab` 子代理数据契约对齐。

## 修好判据

- 确定并打通服务端 `buildProcessDetail` 对子代理 session 的真实采集（或明确退役未落地的死契约），通过一条端到端测试从真实 `buildProcessDetail` 输出直喂 `processDocument` 验证渲染与资源地址正确。
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `buildProcessDetail and ProcessTab share the exact subagents contract shape`

## 红绿证据

- 先红: `node --test --test-name-pattern="buildProcessDetail and ProcessTab share the exact subagents contract shape" tests/contracts/cockpit-documents.spec.mjs` -> AssertionError (`undefined` vs expected `subagents` array)
- 后绿: `node --test tests/contracts/cockpit-documents.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/reachability.spec.mjs` -> 106/106 pass
- 变异: `pnpm backlog:prove-red BUG-297-process-subagent-chat-links-dead-server-contract`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 0ab7d944..8306a683 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -3381,7 +3381,12 @@ function subagentChatAddress(parentSessionId, childSessionId, mode) {
 }
 
 function collectSubagents(d) {
-  var list = Array.isArray(d && d.subagents) ? d.subagents : [];
+  var list = Array.isArray(d && d.subagents) ? d.subagents.slice() : [];
+  (d && Array.isArray(d.steps) ? d.steps : []).forEach(function (step) {
+    if (step && step.subagentSessionId) {
+      list.push({ sessionId: step.subagentSessionId, mode: step.mode || 'unknown', role: step.id });
+    }
+  });
   return list.filter(function (item) { return item && item.sessionId; });
 }
 
diff --git b/packages/bizsim-pack/src/client/surfaces/process.mjs a/packages/bizsim-pack/src/client/surfaces/process.mjs
index 91920e37..01a5f7d9 100644
--- b/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -16,7 +16,12 @@ export function subagentChatAddress(parentSessionId, childSessionId, mode) {
 }
 
 function collectSubagents(d) {
-  var list = Array.isArray(d && d.subagents) ? d.subagents : [];
+  var list = Array.isArray(d && d.subagents) ? d.subagents.slice() : [];
+  (d && Array.isArray(d.steps) ? d.steps : []).forEach(function (step) {
+    if (step && step.subagentSessionId) {
+      list.push({ sessionId: step.subagentSessionId, mode: step.mode || 'unknown', role: step.id });
+    }
+  });
   return list.filter(function (item) { return item && item.sessionId; });
 }
 
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index 0bd3c78e..5da8a24f 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -7,7 +7,6 @@ import { GrammarError, parseDocument } from '../lib/document.mjs';
 import { validationVerdict } from '../lib/md.mjs';
 import { PHASES } from '../lib/state.mjs';
 import { PHASE_LOG_GATES } from '../lib/check.mjs';
-import { listChildSubagents } from '../lib/session-log.mjs';
 
 /**
  * Read-only process document for the cockpit. It reads only known bundle files,
@@ -395,32 +394,13 @@ function exceptionOf(phase, state, pev) {
   return null;
 }
 
-function readSubagents(state, options) {
-  const opts = options && options.sessionsDir !== undefined ? { sessionsDir: options.sessionsDir } : {};
-  const fromLogs = listChildSubagents(state?.session_id, opts);
-  const byId = new Map(fromLogs.map((entry) => [entry.sessionId, entry]));
-  for (const item of Array.isArray(state?.subagents) ? state.subagents : []) {
-    if (byId.size >= 32) break;
-    if (!item || typeof item.sessionId !== 'string' || item.sessionId.trim() === '') continue;
-    if (byId.has(item.sessionId)) continue;
-    const mode = item.mode === 'one-shot' || item.mode === 'continuable' ? item.mode : 'unknown';
-    byId.set(item.sessionId, {
-      sessionId: item.sessionId,
-      mode,
-      role: typeof item.role === 'string' && item.role.trim() !== '' ? item.role : item.sessionId,
-    });
-  }
-  return [...byId.values()].sort((a, b) => a.sessionId.localeCompare(b.sessionId));
-}
-
 /**
  * Build the bounded process document for one run.
  * @param {string} runDir absolute run bundle directory.
  * @param {object} state the parsed state.json.
- * @param {{ sessionsDir?: string | null }} [options] optional test/runtime overrides.
  * @returns {object} the process document; never throws for a readable bundle.
  */
-export function buildProcessDetail(runDir, state, options = {}) {
+export function buildProcessDetail(runDir, state) {
   const errors = [];
   const hitl = parseHitl(runDir, errors);
   const files = caseFiles(runDir);
@@ -459,7 +439,6 @@ export function buildProcessDetail(runDir, state, options = {}) {
     hitl,
     checks: { total: checks.length, shown: shown.length, rows: shown },
     scope: scopeOf(hitl, state),
-    subagents: readSubagents(state, options),
     truncated: checksTruncated || verdictsTruncated || pev.truncated,
     errors,
   };
diff --git b/packages/bizsim-pack/src/lib/session-log.mjs a/packages/bizsim-pack/src/lib/session-log.mjs
index 1b3f6c3d..da7f75b3 100644
--- b/packages/bizsim-pack/src/lib/session-log.mjs
+++ a/packages/bizsim-pack/src/lib/session-log.mjs
@@ -317,7 +317,6 @@ function readSessionMeta(event, data, meta) {
     if (Number.isInteger(event.delegationDepth)) meta.delegationDepth = event.delegationDepth;
   }
   if (type === 'subagent/descriptor' && typeof data.label === 'string') meta.label = data.label;
-  if (type === 'subagent/descriptor' && typeof data.mode === 'string') meta.mode = data.mode;
   if (type === 'working-directory/change' && typeof data.cwd === 'string') meta.workingDirectory = data.cwd;
   // The page can switch the seat after the session exists; the header keeps the
   // creation default, so the last selection is the effective preset.
@@ -339,7 +338,6 @@ export function summarizeSessionLog(logPath) {
     origin: null,
     delegationDepth: null,
     label: null,
-    mode: null,
   };
   let systemText = '';
   let assistantText = '';
@@ -405,7 +403,6 @@ export function summarizeSessionLog(logPath) {
     origin: meta.origin,
     delegationDepth: meta.delegationDepth,
     label: meta.label,
-    mode: meta.mode,
     tools: Array.isArray(tools) ? tools.slice(0, 100) : [],
     systemText: systemText.trim(),
     assistantText: assistantText.trim(),
@@ -423,69 +420,3 @@ export function summarizeSessionLog(logPath) {
     },
   };
 }
-
-function configuredSessionsRoot() {
-  const home = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
-  return home === '' ? null : path.resolve(home, 'sessions');
-}
-
-function realChildDirs(dir) {
-  try {
-    return fs.readdirSync(dir, { withFileTypes: true })
-      .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !entry.name.startsWith('.'))
-      .map((entry) => ({ name: entry.name, dir: path.join(dir, entry.name) }));
-  } catch {
-    return [];
-  }
-}
-
-function scanSessionCandidates(root) {
-  const out = [];
-  for (const level1 of realChildDirs(root)) {
-    if (validSessionId(level1.name)) out.push(level1);
-    for (const level2 of realChildDirs(level1.dir)) {
-      if (validSessionId(level2.name)) out.push(level2);
-    }
-  }
-  return out;
-}
-
-function readSubagentMeta(sessionId, dir, root) {
-  const meta = { id: sessionId, parentSession: null, origin: null, agentPreset: null, label: null, mode: null };
-  let seen = 0;
-  try {
-    if (!insidePath(root, dir)) return null;
-    const log = resolveSessionLog(dir);
-    if (!log) return null;
-    forEachSessionEvent(log, (event) => {
-      seen += 1;
-      const type = String(event.type ?? event.kind ?? '');
-      if (type === 'session' && typeof event.id === 'string') meta.id = event.id;
-      readSessionMeta(event, event.data ?? {}, meta);
-      if (seen >= 32 || (meta.origin !== null && meta.mode !== null && meta.label !== null)) return false;
-      return true;
-    });
-  } catch {
-    return null;
-  }
-  return meta;
-}
-
-/**
- * List bounded direct child subagent sessions for `parentSessionId` without
- * scanning `~/.dsh` when isolated or failing on corrupt logs.
- */
-export function listChildSubagents(parentSessionId, { sessionsDir = configuredSessionsRoot(), max = 32 } = {}) {
-  if (max <= 0 || typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir || !fs.existsSync(sessionsDir)) {
-    return [];
-  }
-  const items = [];
-  for (const candidate of scanSessionCandidates(sessionsDir)) {
-    const meta = readSubagentMeta(candidate.name, candidate.dir, sessionsDir);
-    if (!meta || meta.origin !== 'subagent' || meta.parentSession !== parentSessionId) continue;
-    const mode = meta.mode === 'one-shot' || meta.mode === 'continuable' ? meta.mode : 'unknown';
-    items.push({ sessionId: meta.id, mode, role: meta.label || meta.agentPreset || meta.id });
-    if (items.length >= max) break;
-  }
-  return items.sort((a, b) => a.sessionId.localeCompare(b.sessionId));
-}
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.mjs`（`buildProcessDetail`、`readSubagents`）
- `packages/bizsim-pack/src/lib/session-log.mjs`（`listChildSubagents`、`readSessionMeta`）
- `packages/bizsim-pack/src/client/surfaces/process.mjs`（`collectSubagents`）
- `packages/bizsim-pack/src/client/client.js`
- `tests/contracts/cockpit-documents.spec.mjs`
- `packages/bizsim-pack/src/client/surfaces/process.mjs`（`collectSubagents`、`ProcessTab`、`subagentChatAddress`）
