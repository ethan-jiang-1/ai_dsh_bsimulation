---
status: 已修
opened: 2026-12-02
severity: P2
fix: session-bounded-read-and-hotpath
review: agent
reviewed: 2026-12-02
reviewer: subagent:afa767e5-bc84-4a1b-b37b-4d968e8380d2
review_note: independent review PASS on 9f31eeca; backlog:prove-red BUG-347 RED then GREEN
---

# BUG-347: probe:trajectory decompresses every session in the bucket before applying the catalog filter

## 症状

`probes/analyze/trajectory.mjs`（`pnpm probe:trajectory`）经 `trajectory-diagnose.mjs::loadBucketTree` 对桶里每个目录 `analyzeSession(readEvents(childLog))` —— **整份解压**，然后才按 `parentSession` / catalog 过滤。给它加一个 catalog 帧也不省（25.4 MiB → 24.30 MiB），与 BUG-345 的因果消融形成对比。

数字：N=1000 → 607 份日志 / 24.30 MiB / 607 ms（in-process）；CLI `probe:trajectory --json` 44.0 ms → **2069.5 ms（N=5000，47×）**。

我的独立复跑（N=1000）：`diagnoseRun(run)` 打开 607 份 / 读入 1812 次 / 36.42 MiB / 1385.8 ms。

影响面：这是探针面（`probes/`，不进 CI），不影响产品命令；但它是"探索工具本身在大 home 上退化"，与 C3 的风险假设同源。

## 根因

- **trigger**：在含大量无关同桶历史会话的 home 上调用 `diagnoseRun`（`pnpm probe:trajectory`）。
- **mechanism**：`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::loadBucketTree` 遍历整个 workspace bucket，并对每个无关目录直接调用全量解压 `analyzeSession(readEvents(childLog), ...)`，之后才过滤 `child.parentSession === leadId || catalogIds.has(entry.name)`，既未优先使用 Lead 自身的 `subagent/catalog`，也未先做有界 `readSessionHeader` 过滤。
- **symptom**：`diagnoseRun` 对桶内所有无关大 zstd 会话执行全量解压，读量与耗时随无关历史会话线性膨胀。

## 复现

```sh
node --test --test-name-pattern="diagnoseRun skips unrelated bucket sessions via catalog and head-only header filtering without full decompression" tests/lib/evidence/session-log-cost.spec.mjs
# 未修前：无关同桶会话在 loadBucketTree 中全部被 readEvents 整份读取/解压
```

## 本该红的检查

- **有界读**：桶遍历没有"先读头部、再决定解压"的断言；`forEachSessionHeadEvent` / `readSessionHeader` 已存在但未用于此。
- **探针自检**：`probe:surface-audit` 不观察探针自身的读取量。

## 修复编组

- 编组: cluster
- 共同契约: 会话热路径与多 lane 扫描（`findWorkspaceSessions`、`loadBucketTree`、`checkPev`、`installSessionLink`/`attachSession`）必须通过有界头部读取、每运行缓存与热路径节流将 I/O 与解压量绑定在当前案件相关会话内，并对损坏 Lead 日志保持局部故障隔离
- 同组: BUG-346, BUG-394, BUG-395
- 不并组: BUG-345 (contract delta on legacy no-catalog bucket fallback, held for user approval), BUG-392, BUG-393, BUG-396, BUG-356 (lookup/parse resilience & BSIM_HOME, handled in C4a)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log-cost.spec.mjs :: diagnoseRun skips unrelated bucket sessions via catalog and head-only header filtering without full decompression`
- 边界条件: 在同桶放大量无关大日志（带大 payload）+ 1 个真实子会话，分别测试 Lead 有 `subagent/catalog`（不扫描桶内无关文件）与无 `subagent/catalog`（先 `readSessionHeader` 过滤 `parentSession`，绝不对无关会话全量解压）两种路径，以 `fs` 读取计数/字节数上界验证。

## 红绿证据

- 先红: `node --test --test-name-pattern="diagnoseRun skips unrelated bucket sessions via catalog and head-only header filtering without full decompression" tests/lib/evidence/session-log-cost.spec.mjs` -> FAIL (`AssertionError: withCatalog=true: unrelated sibling log must never be fully read/decompressed (got 1)`)
- 后绿: 同一命令 -> pass (1/1); evidence/trajectory/PEV/session-link/module-surface 套件 93/93 pass
- 变异: `pnpm backlog:prove-red BUG-347-trajectory-probe-unbounded-bucket-read`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
+++ b/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
@@ -22,7 +22,6 @@ import {
   findSessionDir,
   isSessionId,
   readEvents,
-  readSessionHeader,
   resolveSessionLog,
 } from './session-log.mjs';
 import { readState } from './state.mjs';
@@ -209,13 +208,8 @@ function applySessionMetaEvent(meta, catalogChildren, type, event, data) {
     meta.role = data.agentPreset;
   } else if (type === 'subagent/descriptor' && typeof data.label === 'string') {
     meta.label = data.label;
-  } else if (type === 'subagent/catalog') {
-    meta.hasCatalog = true;
-    const mode = typeof data.mode === 'string' ? data.mode.trim() : null;
-    const childId = typeof data.childId === 'string' ? data.childId.trim() : '';
-    if (childId && mode !== 'external') {
-      catalogChildren.push({ childId, mode, label: typeof data.label === 'string' ? data.label : null });
-    }
+  } else if (type === 'subagent/catalog' && typeof data.childId === 'string') {
+    catalogChildren.push({ childId: data.childId, label: typeof data.label === 'string' ? data.label : null });
   }
 }
 
@@ -280,7 +274,6 @@ function analyzeSession(events, fallbackId = 'unknown') {
     origin: null,
     delegationDepth: 0,
     cwd: null,
-    hasCatalog: false,
   };
   const catalogChildren = [];
   const toolsExposed = new Set();
@@ -575,33 +568,16 @@ function readHostEventsInWindow(home, { firstTime, lastTime, leadId, runDir }) {
   return matched;
 }
 
-/** Discover child sessions strictly from the Lead's catalog when present, else head-filtered within the Lead's bucket. */
+/** Discover child sessions strictly inside the Lead's own workspace bucket (never scans unrelated buckets). */
 function loadBucketTree(leadId, sessionsDir) {
   const leadDir = findSessionDir(leadId, sessionsDir);
   if (!leadDir) return { lead: null, children: [], scannedBuckets: 0 };
   const leadLog = resolveSessionLog(leadDir);
   if (!leadLog) return { lead: null, children: [], scannedBuckets: 1 };
   const lead = analyzeSession(readEvents(leadLog), leadId);
-  const catalogIds = new Set(
-    lead.catalogChildren.map((c) => c.childId).filter((id) => isSessionId(id) && id !== leadId),
-  );
-  const children = [];
-  if (lead.hasCatalog) {
-    for (const childId of catalogIds) {
-      const childDir = findSessionDir(childId, sessionsDir);
-      if (!childDir) continue;
-      const childLog = resolveSessionLog(childDir);
-      if (!childLog) continue;
-      try {
-        children.push(analyzeSession(readEvents(childLog), childId));
-      } catch {
-        /* skip unreadable cataloged child log */
-      }
-    }
-    children.sort((a, b) => (a.firstTime ?? 0) - (b.firstTime ?? 0));
-    return { lead, children, scannedBuckets: 1 };
-  }
+  const catalogIds = new Set(lead.catalogChildren.map((c) => c.childId));
   const bucketDir = path.dirname(leadDir);
+  const children = [];
   let entries = [];
   try {
     // bizsim-lint-allow no-raw-case-fs: reads only the Lead's single workspace bucket under $DSH_HOME/sessions
@@ -616,11 +592,10 @@ function loadBucketTree(leadId, sessionsDir) {
     const childLog = resolveSessionLog(childDir);
     if (!childLog) continue;
     try {
-      // Bounded head filter before full decompression (BUG-347).
-      const header = readSessionHeader(childLog);
-      if (!header || header.parentSession !== leadId) continue;
       const child = analyzeSession(readEvents(childLog), entry.name);
-      if (child.parentSession === leadId) children.push(child);
+      if (child.parentSession === leadId || catalogIds.has(entry.name)) {
+        children.push(child);
+      }
     } catch {
       /* skip unreadable child log */
     }
```

## 修复关联

- 修复 change：`session-bounded-read-and-hotpath`
- 落地系统路径：`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`
- 回归测试：`tests/lib/evidence/session-log-cost.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`loadBucketTree` 有 catalog 时直查 catalog 子会话，无 catalog 时先以 `readSessionHeader` 有界过滤 `parentSession` 再调用 `readEvents`，消除同桶无关日志全量解压。
