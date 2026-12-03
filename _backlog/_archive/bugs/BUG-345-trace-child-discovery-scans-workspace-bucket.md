---
status: 已修
opened: 2026-12-02
severity: P1
fix: v4-catalog-authoritative-child-discovery
review: agent
reviewed: 2026-12-03
reviewer: subagent:964a0003-c3c2-4831-aaeb-9f004d52ccab
review_note: BUG-345 (ef4c8f7b): DSH v4 catalog-authoritative child discovery + run/evidence spec delta; backlog:prove-red RED->GREEN PASS; independent review PASS
---

# BUG-345: bsim trace --json scans every session in the workspace bucket when the parent has no subagent/catalog frame

## 症状

Lead 日志里没有 `subagent/catalog` 事件时，`childSessionCandidates` 落到"桶规则"：把 linked 会话**所在 workspace bucket 的全部 session 目录**当候选，逐个读日志头。DSH 按 workspace 路径分桶，所以一个项目的历史会话全在同一桶，读量随 home 线性增长。

同一份 run 数据、只差 home 里的会话日志（in-process fs 计数，与机器负载无关）：

| home | 打开的候选日志 | 读入 | `traceFacts`（= `bsim trace --json`） |
|---|---|---|---|
| 空 home | 1 | 0.00 MiB | 3.3 ms |
| N=100 | 63 | 1.31 MiB | 7.3 ms |
| N=1000 | 607 | 12.13 MiB | 33.2 ms |
| N=5000 | 2940 | 62.61 MiB | 380 ms |

CLI 端 wall（交错采样、min of 3）：`bsim trace --json` 178.7 ms → **2217.3 ms（12.4×）**；`bsim check --gate trace` 45.1 → 255.9 ms。

**因果消融**：同一份 N=1000 home，只给 linked 日志追加一个 109 字节的 `subagent/catalog` 帧（`mode:'external'`、无 childId，候选列表仍为空、输出不变）→ 打开的日志 **607 → 1**，读入 **12.13 MiB → 0.00 MiB**。这是路径切换的因果证明，不是相关性。

**真实数据佐证**：本仓库 dev home 里随机 40 份真实日志，40/40 都没有 `subagent/catalog` → 桶回退是常态路径，不是 legacy 边角。

契约出处：`childSessionCandidates` 自己的注释"bounded to what the parent itself accounts for … the read is bounded by this case rather than by the DSH home"；作战卡 C3 Oracle「耗时不能随 home 大小线性增长」；BUG-335 是同一个用户可见命令的上一处线性读。

同族：BUG-346、BUG-347、BUG-356（"会话日志读取无界/粒度不一致"家族，owner 与入口各异）。

## 根因

- **trigger**：对一个未派发任何子代理的 DSH v4 Lead 会话（`session.v4.jsonl[.zstd]` 中自然不含任何 `subagent/catalog` 帧——实测 dev home 40/40 日志皆如此）执行 `bsim trace --json`、`bsim check --gate trace`、`bsim check --gate pev`、`diagnoseRun` 或 cockpit process 投影。
- **mechanism**：`packages/bizsim-pack/src/lib/session-log.mjs::readParentCatalog` / `childSessionCandidates`（以及 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::loadBucketTree` 中的重复分支）把“日志无 `subagent/catalog` 事件”一概视为 pre-catalog 旧日志并回退扫描父会话所在的整个 workspace bucket。但在 DSH v4 契约中（`vendor/dsh/packages/subagent/subagent/src/manager.ts::establishCatalogChild` 与 `session-format-v3-to-v4`），每个本地子代理创建都会必然在父 v4 日志写入 `subagent/catalog`，因此 v4 父日志不含 `subagent/catalog` 等价于“0 个子会话”，绝不是“请全桶兜底”。
- **symptom**：每次 `traceFacts` / `listChildSubagents` / `diagnoseRun` 都在常态无子代理路径上线性扫描整个 workspace bucket（N=1000 打开 607 个日志 / 12.13 MiB；N=5000 打开 2940 个日志 / 62.61 MiB / 2.2s）。
- **boundary**：DSH v4 父日志（`session.v4.jsonl` / `session.v4.jsonl.zstd`）以 `subagent/catalog` 为唯一权威候选源（0 条 catalog 即返回 `[]`，绝不扫描 workspace bucket，保持 O(1) 打开数）；仅对历史 pre-catalog 的 DSH v3 父日志（`session.v3.jsonl` / `session.v3.jsonl.zstd`）在无 catalog 时保留单桶回退，且 `trajectory-diagnose.mjs::loadBucketTree` 复用到单一 owner `childSessionCandidates`。

## 复现

```sh
node runtime/explore/c3-2026-12-02/repro/probe-reads.mjs --home runtime/explore/c3-2026-12-02/home/dirty-1000
# 我的复跑：childSessionsForRun 607 logs / 12.12 MiB / 788.6 ms；traceFacts 607 / 12.13 MiB / 253.4 ms
node runtime/explore/c3-2026-12-02/repro/add-catalog.mjs --from runtime/explore/c3-2026-12-02/home/dirty-1000 \
  --to runtime/explore/c3-2026-12-02/home/dirty-1000-catalog
# 同一读数：607 → 1 logs、12.13 → 0.00 MiB
```

证据：`runtime/explore/c3-2026-12-02/evidence/`（`--verify` 自检 999/999、4999/4999 条目落在声称的类别里；大日志是真合法多帧 zstd，非 BUG-336 的假毒药）。

## 本该红的检查

- **有界读**：BUG-335 的"有界"断言只覆盖 `subagent/catalog` 存在的路径；桶回退分支既没有界，也没有测试。
- **性能回归**：BUG-336 修了毒药日志，但没有一条"同输出下读取量不随 N 增长"的计数断言。

## 修复编组

- 编组: solo
- 共同契约: DSH v4 父日志以 `subagent/catalog` 为子会话发现的唯一权威（0 条 catalog 即 0 子会话，O(1) 不扫桶），仅 legacy v3 无 catalog 日志保留父单桶回退（`run/evidence`）
- 同组: BUG-345
- 不并组: 其余 81 个 bug 已在 C0–C8 归档；本卡涉及 `run/evidence` spec 明确化 v4 vs v3 边界，单卡收口

## 修好判据

- 永久回归: tests/lib/evidence/session-log-cost.spec.mjs :: v4 parent with no subagent/catalog does not scan workspace bucket while legacy v3 retains bucket fallback

## 红绿证据

- 先红: `node --test --test-name-pattern="v4 parent with no subagent/catalog does not scan workspace bucket while legacy v3 retains bucket fallback" tests/lib/evidence/session-log-cost.spec.mjs` -> AssertionError: `childSessionCandidates` returned 43 workspace-bucket siblings for a childless v4 parent instead of `[]`
- 后绿: 同一命令 -> pass（`siblingOpens === 0` 且 legacy v3 仍正常发现子会话）
- 变异: `pnpm backlog:prove-red BUG-345-trace-child-discovery-scans-workspace-bucket`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/session-log.mjs b/packages/bizsim-pack/src/lib/session-log.mjs
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -667,27 +667,20 @@ function realChildDirs(dir) {
   }
 }
 
-function sessionLogGeneration(logPath) {
-  const match = path.basename(logPath).match(LOG_NAME);
-  return match ? match[1] : null;
-}
-
 /**
  * The parent's own account of its direct children, read from the parent log.
  *
  * DSH appends one `subagent/catalog` event per local child when the child is
- * created (`@deepseek-ai/dsh-subagent`'s `establishCatalogChild`), and v3->v4
- * migration backfills historical children into `subagent/catalog`, so every DSH
- * v4 log is catalog-authoritative: zero `subagent/catalog` events means zero
- * children, never "scan the whole workspace bucket" (BUG-345). Only pre-catalog
- * legacy v3 logs without any catalog events fall back to the parent's bucket.
+ * created (`@deepseek-ai/dsh-subagent`'s `establishCatalogChild`), so the parent
+ * log is the authoritative, case-sized candidate set. `present` distinguishes
+ * "the log carries no catalog" (legacy, bucket rule applies) from "the catalog
+ * names only external children" (no local session to verify, so no fallback).
  * External entries name a child that has no session in this home.
  */
 function readParentCatalog(dir) {
-  const log = resolveSessionLog(dir);
-  if (!log) return { ids: [], authoritative: true };
-  const isV4 = sessionLogGeneration(log) === 'v4';
   try {
+    const log = resolveSessionLog(dir);
+    if (!log) return { ids: [], present: false };
     const ids = [];
     const seen = new Set();
     let present = false;
@@ -701,28 +694,28 @@ function readParentCatalog(dir) {
       ids.push(id);
       return true;
     });
-    return { ids, authoritative: present || isV4 };
+    return { ids, present };
   } catch {
-    // A corrupt v4 log stays bounded (never scans the workspace bucket); only a
-    // pre-catalog v3 log falls back to the parent's bucket.
-    return { ids: [], authoritative: isV4 };
+    // An unreadable parent log cannot declare children; the caller falls back to
+    // the bucket rule and reports what it can verify.
+    return { ids: [], present: false };
   }
 }
 
 /**
  * The candidate child sessions of one parent, bounded to what the parent itself
- * accounts for: on DSH v4 (catalog-authoritative) and any log carrying
- * `subagent/catalog`, strictly the child ids its own log catalogues; only for a
- * pre-catalog legacy v3 log with no catalog at all, the siblings in the parent's
- * project bucket. A parent outside this home has no candidates: the home is not
- * this case's history, so the listing never enumerates it (BUG-335, BUG-345).
+ * accounts for: the child ids its own log catalogues, or — for a legacy log with
+ * no catalog at all — the siblings in the parent's project bucket. A parent
+ * outside this home has no candidates: the home is not this case's history, so
+ * the listing never enumerates it (BUG-335 measured 4.3 GB of unrelated sessions
+ * on a developer home for a single projection).
  */
 export function childSessionCandidates(parentSessionId, { sessionsDir = configuredSessionsRoot() } = {}) {
   if (typeof parentSessionId !== 'string' || parentSessionId.trim() === '' || !sessionsDir) return [];
   const parentDir = findSessionDir(parentSessionId, sessionsDir);
   if (!parentDir) return [];
   const catalog = readParentCatalog(parentDir);
-  if (catalog.authoritative) {
+  if (catalog.present) {
     const out = [];
     for (const id of catalog.ids) {
       const dir = findSessionDir(id, sessionsDir);
diff --git a/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs b/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
--- a/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
+++ b/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
@@ -15,10 +15,9 @@ import {
   WRITE_TOOLS,
 } from '../host/trace-log.mjs';
 import { GrammarError, parseDocument, tableRows } from './document.mjs';
-import { packRoot } from './paths.mjs';
+import { insidePath, packRoot } from './paths.mjs';
 import { caseFiles } from './read.mjs';
 import {
-  childSessionCandidates,
   classifyTurnEnd,
   findSessionDir,
   isSessionId,
@@ -576,7 +575,7 @@ function readHostEventsInWindow(home, { firstTime, lastTime, leadId, runDir }) {
   return matched;
 }
 
-/** Discover child sessions from the Lead's catalog (authoritative on DSH v4), falling back via childSessionCandidates only for pre-catalog v3 logs. */
+/** Discover child sessions strictly from the Lead's catalog when present, else head-filtered within the Lead's bucket. */
 function loadBucketTree(leadId, sessionsDir) {
   const leadDir = findSessionDir(leadId, sessionsDir);
   if (!leadDir) return { lead: null, children: [], scannedBuckets: 0 };
@@ -602,14 +601,25 @@ function loadBucketTree(leadId, sessionsDir) {
     children.sort((a, b) => (a.firstTime ?? 0) - (b.firstTime ?? 0));
     return { lead, children, scannedBuckets: 1 };
   }
-  for (const candidate of childSessionCandidates(leadId, { sessionsDir })) {
-    const childLog = resolveSessionLog(candidate.dir);
+  const bucketDir = path.dirname(leadDir);
+  let entries = [];
+  try {
+    // bizsim-lint-allow no-raw-case-fs: reads only the Lead's single workspace bucket under $DSH_HOME/sessions
+    entries = fs.readdirSync(bucketDir, { withFileTypes: true });
+  } catch {
+    entries = [];
+  }
+  for (const entry of entries) {
+    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name === leadId || !isSessionId(entry.name)) continue;
+    const childDir = path.join(bucketDir, entry.name);
+    if (!insidePath(bucketDir, childDir)) continue;
+    const childLog = resolveSessionLog(childDir);
     if (!childLog) continue;
     try {
-      // Bounded head filter before full decompression (BUG-347) for legacy v3 bucket candidates.
+      // Bounded head filter before full decompression (BUG-347).
       const header = readSessionHeader(childLog);
       if (!header || header.parentSession !== leadId) continue;
-      const child = analyzeSession(readEvents(childLog), candidate.name);
+      const child = analyzeSession(readEvents(childLog), entry.name);
       if (child.parentSession === leadId) children.push(child);
     } catch {
       /* skip unreadable child log */
```

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.mjs`
- `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`
- `openspec/specs/run/evidence/spec.md`
- `tests/lib/evidence/session-log-cost.spec.mjs`
