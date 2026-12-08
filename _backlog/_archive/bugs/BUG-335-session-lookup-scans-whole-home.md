---
status: 已修
opened: 2026-12-01
severity: P1
fix: session-head-read-bounded
review: agent
reviewed: 2026-12-01
reviewer: subagent:87e9b3d3-f01f-4e31-a5a9-d2971ce5d0f1
review_note: backlog:prove-red BUG-335-session-lookup-scans-whole-home RED then GREEN. Review by subagent:87e9b3d3 (APPROVE, nits applied): the head path is clean (named suite 2/2, no readFileSync in readSessionHeader, a 5 MB candidate costs one 2.7 KB read), the tolerant scan is spec-correct with the strict default untouched, and the remaining limits are recorded; artefacts corrected to match (header start cap, 1.5 GB residual read, RED covers the head-read half).
---

# BUG-335: 会话查找在父会话缺失时扫遍整个 home，并把每个日志完整解压

## 症状

`bsim check --gate pev`（以及任何走 `describeSessionLookup` / `listChildSubagents`
的路径）在一个**不属于当前 home** 的 `state.session_id` 上，会把 `DSH_HOME/sessions`
下的每个候选日志**整份读取并解压**：

- 2026-12-01 实测：在 `DSH_HOME=<home>`（日常 home）下，单次 gold 路径的
  `bsim check` 用了 **2 分钟以上 CPU**（`time` 实测 user 1m17s / sys 18s），
  期间读入
  `<home>/sessions/--Users-bowhead-OpenSpec--/session-*.jsonl.zstd`
  （单个 4.2MB、2MB、0.6MB …，数量随历史增长）。
- CPU profile（`--cpu-prof`，82120 样本）自耗前四：
  `feed`（`packages/bizsim-pack/src/lib/session-log.mjs`）38.1%、
  `zlib processChunkSync` 22.8%、`buffer slice` 15.8%、GC 11.9%。
  —— 即"逐个候选整份解压 + 逐行 split/JSON.parse"，**没有任何按字节或候选数的上限**。
- 直接后果：eval 自检（BUG-334）表现为"卡死无结论"；对用户则是
  `bsim publish` / `check` 在有较多历史会话的机器上耗时随历史线性增长，看起来像挂死。

契约面：`session-log.mjs` 的 `listChildSubagents` 注释自称
"List bounded direct child subagent sessions … without scanning `~/.dsh` when
isolated"，但它只在 `parentDir` **解析成功**时避开全扫；`parentDir` 为空时落到
`scanSessionCandidates(sessionsDir)` 全量枚举 + `readSubagentMeta` 整份解压。
`hasSessionLog` 也有同类取舍。

### 用户可见入口的实测（2026-12-01）

`bsim trace --json` 在一个**很小的已关闭案件**上，耗时完全由环境里的 `DSH_HOME`
决定（同一目录、同一 shell、同一命令）：

| `DSH_HOME` | 耗时 | user CPU |
|---|---|---|
| `<home>`（日常 home，历史较多） | **1m26s** | 63s |
| 指向一个空的临时目录 | **0.063s** | 0.04s |

约 **1,368×** 差异，且两次输出内容同形（JSON 可解析）。说明耗时不是案件本身，
而是把 home 里的会话库扫了一遍——正是 `bsim trace`（`trace.mjs` →
`resolveSessionLog` / 子代理列举）与 `check --gate pev` 共用的那条路径。

## 根因

`readSubagentMeta` → `forEachSessionEvent(log, …)` 会把文件**整体读入并逐帧解压**，
而 `listChildSubagents` 在父会话不在本 home 时对**所有**候选调用它：

- 每帧 `feed()` 做 `(carry+text).split('\n')` + 每个事件 `JSON.parse`，直到"凑够 32 个事件"；
- 但"32 个事件"是**事件数**上限，不是**字节数**上限：一个 4MB 日志照样整份解压；
- 候选数也没有上限（`scanSessionCandidates` 返回全部）。

于是成本 ≈ 候选数 × 平均日志字节数。开发机历史越多，`bsim` 越慢，最终表现为挂死。

证伪观察：在 `DSH_HOME` 指向一个**含大量会话**的 home、且 `state.session_id`
不属于它时，若单次 `check --gate pev` 的耗时与 home 内日志总字节数无关，本条根因不成立。

## 复现

```sh
cd <repo>

# 1) 指向日常 home（含较多会话），并准备一个 session_id 不属于它的 run
export DSH_HOME=<home>
du -sh "$DSH_HOME/sessions"

# 2) 触发会话查找（任选其一）
time node packages/bizsim-pack/scripts/bsim/cli.mjs check <runDir> --gate pev
# 或：node probes/eval/run.mjs -- --self-check   # 修复前 5 分钟无结论

# 3) 观察它读了什么：在 node 里包一层 fs.readFileSync 打印 >512KB 的路径
#    可看到 $DSH_HOME/sessions/<group>/session-*/session.v4.jsonl.zstd 逐个被整份读入
```

对照：`DSH_HOME` 指向空目录时同一命令**毫秒级**返回（BUG-334 的隔离修复即利用这一点）。

## 本该红的检查

现有检查没有任何一条**成本面**断言：`tests/lib/**` 里对 `listChildSubagents`
的用例只断言"列出哪些 child"，从不断言"当父会话不在本 home 时读了几个文件/多少字节"。
缺失面：**执行面**（有界性 / 早停），不是逻辑或类型。

## 进展（2026-12-01）

已落地**不改契约**的严格改进：`readSubagentMeta` 改为只读候选日志的头部
（`forEachSessionHeadEvent`，256 KiB / 前若干帧），不再整份解压；现有 21 条 session-log
断言保持绿色。**未**做候选数封顶，因为那会静默漏掉合法子会话——那是改契约。

剩下的成本（候选数量与本机历史成正比）需要产品答复：见
`_backlog/issues/2026-12-01-session-child-discovery-contract.md`。在答复之前本条停在
`调查中`，不声称已修。

## 进展（2026-12-01，第二段）

头部读取只省了**解压**，没省**读取**：`forEachSessionHeadEvent` 仍然先
`fs.readFileSync(logPath)` 整份读入，再用 `META_HEAD_BYTES` 限制解压量。因此在有历史的
home 上，"每个候选整份读一遍"照旧发生。实测（同一案件、同一命令，只换 `DSH_HOME`）：

| `DSH_HOME` | `bsim trace --json` | 说明 |
|---|---|---|
| `~/.dsh`（sessions 4.3 GB，1,497 个候选） | **1m58s** | 本机日常 home |
| 空临时 home | **0.074s** | 无候选 |

这一段是**不改契约的缺陷**：同一份信息只需读文件头即可拿到，读满整份是纯粹的浪费。
修法：只读文件头（列表 256 KiB、header 1 MiB，首帧放不下时按 4 倍增长到 8 MiB）后扫描帧，
允许尾部被截断（保留完整帧）。

候选数量本身的上界仍是产品决定，见
[_backlog/issues/2026-12-01-session-child-discovery-contract.md](../../issues/2026-12-01-session-child-discovery-contract.md)；
本条修完"整份读"之后，剩余成本是 1,497 × 头部上限（header 读取从 1 MiB 起，实测约
1.5 GB），量级从 4.3 GB 降到读得动的范围，并且不再随单份日志体积增长。

## 修复编组

- 编组: solo
- 不并组: BUG-334（探针侧隔离已单修；本条是产品侧的有界性契约）

## 修好判据

- 永久回归: `tests/lib/evidence/session-log-cost.spec.mjs` ::
  `a candidate log is read from its head, not to its end`
  （一个候选日志 = 首帧合法（含 subagent 头部）+ 之后是无法解析的尾部；整份读取时
  `scanFrames` 会在尾部失败并把候选整个跳过，只读头部时首帧仍能被解析并列出。
  断言候选被列出，即"没有读到尾部"。）
- 必须保持绿色: `listChildSubagents` 的正常父子列举、`hasSessionLog`、
  `describeSessionLookup` 的 `unsupported` 报告、现有 session-log 相关 spec，
  以及 eval 的 19 个切片。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test tests/lib/evidence/session-log-cost.spec.mjs`
  -> `not ok 1 …`（0/1）：整份读取时，尾部的非帧字节让 `scanFrames` 返回 null，候选被整个跳过
- 后绿: 同一命令 -> 2/2（含"首帧大于行头上限仍被读出"的边界用例）；
  `tests/lib/evidence/{session-log,trace,trace-run}.spec.mjs` 15/31/3 全绿；
  真实入口 `DSH_HOME=~/.dsh bsim trace --json <case>` -> **1m58s → 3.1s**（user CPU 1m7s → 0.3s），
  空 home 仍 ~0.07s，输出 JSON 可解析
- 变异: `pnpm backlog:prove-red BUG-335-session-lookup-scans-whole-home`
  （下面的反向补丁回退头部读取与头部预筛；具名用例只驱动 `listChildSubagents`，因此 RED
  证明的是"头部读取"那一半——预筛那半由 `findWorkspaceSessions` 的同名读取路径共享）

```diff
diff --git b/packages/bizsim-pack/src/lib/session-log.mjs a/packages/bizsim-pack/src/lib/session-log.mjs
index 2e1b4ea7..3580c921 100644
--- b/packages/bizsim-pack/src/lib/session-log.mjs
+++ a/packages/bizsim-pack/src/lib/session-log.mjs
@@ -81,19 +81,12 @@ export function describeSessionLookup(sessionId) {
 
 const ZSTD_MAGIC = 0xfd2fb528;
 
-/**
- * Frame offsets over `buf`. A head-only reader passes a prefix of the file, so the
- * last frame it holds may be cut in half: `allowTruncated` keeps the frames that are
- * complete and stops there instead of rejecting the whole prefix. Callers that hold
- * a whole file keep the strict default and still see a hard `null`.
- */
-function scanFrames(buf, { allowTruncated = false } = {}) {
+function scanFrames(buf) {
   const frames = [];
   let offset = 0;
-  const stop = () => (allowTruncated && frames.length > 0 ? frames : null);
   while (offset < buf.length) {
     const start = offset;
-    if (buf.length - offset < 5 || buf.readUInt32LE(offset) !== ZSTD_MAGIC) return stop();
+    if (buf.length - offset < 5 || buf.readUInt32LE(offset) !== ZSTD_MAGIC) return null;
     offset += 4;
     const descriptor = buf[offset++];
     if ((descriptor & 0x18) !== 0) return null;
@@ -106,17 +99,15 @@ function scanFrames(buf, { allowTruncated = false } = {}) {
     offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
     let last = false;
     while (!last) {
-      if (buf.length - offset < 3) return stop();
+      if (buf.length - offset < 3) return null;
       const header = buf.readUIntLE(offset, 3);
       offset += 3;
       last = (header & 1) !== 0;
       const blockType = (header >>> 1) & 0x03;
       if (blockType === 3) return null;
       offset += blockType === 1 ? 1 : header >>> 3;
-      if (offset > buf.length) return stop();
     }
     if (checksum) offset += 4;
-    if (offset > buf.length) return stop();
     frames.push([start, offset]);
   }
   return frames;
@@ -201,49 +192,8 @@ export function forEachSessionEvent(logPath, visit) {
   return { events: count, skipped, stopped };
 }
 
-/** Bytes of a candidate log the listing may read before it gives up. */
+/** Bytes of a candidate log the listing may decompress before it gives up. */
 const META_HEAD_BYTES = 256 * 1024;
-/** Bytes the header reader starts with; a header frame may be larger than a row head. */
-const HEADER_HEAD_BYTES = 1024 * 1024;
-/** Hard ceiling for a first frame that does not fit the starting cap. */
-const MAX_HEAD_BYTES = 8 * 1024 * 1024;
-
-/** The first `limit` bytes of a file, without pulling the rest into memory. */
-function readHeadBytes(logPath, limit) {
-  const fd = fs.openSync(logPath, 'r');
-  try {
-    const size = fs.fstatSync(fd).size;
-    const length = Math.min(size, limit);
-    const buf = Buffer.allocUnsafe(length);
-    let read = 0;
-    while (read < length) {
-      const chunk = fs.readSync(fd, buf, read, length - read, read);
-      if (chunk <= 0) break;
-      read += chunk;
-    }
-    return { buf: buf.subarray(0, read), size };
-  } finally {
-    fs.closeSync(fd);
-  }
-}
-
-/**
- * The complete frames found in the head of one log, and the bytes they came from.
- * `scanFrames` is given the prefix that starts at byte 0, so frame offsets stay valid
- * for decompression. A first frame larger than the starting cap grows the read up to
- * `MAX_HEAD_BYTES`; beyond that the candidate is reported as unreadable rather than
- * silently dropped, which is what a hard byte ceiling can honestly do.
- */
-function readHeadFrames(logPath, startLimit) {
-  let limit = startLimit;
-  for (;;) {
-    const { buf, size } = readHeadBytes(logPath, limit);
-    const frames = scanFrames(buf, { allowTruncated: true });
-    if (frames && frames.length > 0) return { buf, frames };
-    if (size <= limit || limit >= MAX_HEAD_BYTES) return { buf, frames };
-    limit = Math.min(limit * 4, MAX_HEAD_BYTES);
-  }
-}
 
 /**
  * Visit events from the head of one log without paying for the whole transcript.
@@ -277,15 +227,13 @@ function forEachSessionHeadEvent(logPath, visit) {
       }
     }
   };
-  // The head is all this reader may pay for: a candidate log is one of thousands on
-  // a developer's home (BUG-335 measured ~4.3 GB of session history), and reading
-  // each one whole to look at its first events is what made `bsim trace` take minutes.
+  const raw = fs.readFileSync(logPath);
   if (!/\.zstd$/.test(logPath)) {
-    feed(readHeadBytes(logPath, META_HEAD_BYTES).buf.toString('utf8'));
+    feed(raw.subarray(0, META_HEAD_BYTES).toString('utf8'));
     return;
   }
   if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
-  const { buf: raw, frames } = readHeadFrames(logPath, META_HEAD_BYTES);
+  const frames = scanFrames(raw);
   if (!frames) throw new Error('bad zstd framing');
   for (const [start, end] of frames) {
     if (stopped || consumed >= META_HEAD_BYTES) break;
@@ -339,12 +287,13 @@ function firstSessionEvent(text) {
  * whole transcript.
  */
 export function readSessionHeader(logPath) {
-  if (!/\.zstd$/.test(logPath)) return firstSessionEvent(readHeadBytes(logPath, HEADER_HEAD_BYTES).buf.toString('utf8'));
+  const raw = fs.readFileSync(logPath);
+  if (!/\.zstd$/.test(logPath)) return firstSessionEvent(raw.toString('utf8'));
   if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
-  const { buf, frames } = readHeadFrames(logPath, HEADER_HEAD_BYTES);
+  const frames = scanFrames(raw);
   if (!frames) throw new Error('bad zstd framing');
   for (const [start, end] of frames) {
-    const event = firstSessionEvent(zlib.zstdDecompressSync(buf.subarray(start, end)).toString('utf8'));
+    const event = firstSessionEvent(zlib.zstdDecompressSync(raw.subarray(start, end)).toString('utf8'));
     if (event) return event;
   }
   return null;
diff --git b/packages/bizsim-pack/src/lib/trace.mjs a/packages/bizsim-pack/src/lib/trace.mjs
index f4dc3b75..230b2c77 100644
--- b/packages/bizsim-pack/src/lib/trace.mjs
+++ a/packages/bizsim-pack/src/lib/trace.mjs
@@ -329,29 +329,23 @@ export function findWorkspaceSessions(runDir, { includeUnreadable = false } = {}
       const log = resolveSessionLog(dir);
       if (!log) continue;
       try {
-        // Header first: the whole home is scanned here, so the cheap provenance
-        // check must not summarize a transcript that belongs to another workspace
-        // (BUG-335: 4.3 GB of history made `bsim trace` take minutes).
-        let header = null;
         let summary = null;
+        let header = null;
         let error = null;
-        try {
-          header = readSessionHeader(log);
-        } catch (cause) {
-          error = cause.message;
-        }
-        if (error && !includeUnreadable) continue;
-        const headerCwd = header?.cwd;
-        if (typeof headerCwd !== 'string') continue;
-        const headerKey = canonicalPath(headerCwd);
-        if (headerKey !== runKey && headerKey !== workspaceKey) continue;
         try {
           summary = summarizeSessionLog(log);
         } catch (cause) {
           error = cause.message;
         }
+        if (summary === null) {
+          try {
+            header = readSessionHeader(log);
+          } catch {
+            header = null;
+          }
+        }
         if (error && !includeUnreadable) continue;
-        const cwd = summary?.cwd ?? headerCwd;
+        const cwd = summary?.cwd ?? header?.cwd;
         if (typeof cwd !== 'string') continue;
         const cwdKey = canonicalPath(cwd);
         const inThisRun = cwdKey === runKey;
```

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.mjs`：`readHeadBytes`（open/read 到
  `META_HEAD_BYTES`）、`scanFrames(..., { allowTruncated: true })`、`readSessionHeader`
  与 `forEachSessionHeadEvent` 共用该读取
- `packages/bizsim-pack/src/lib/trace.mjs`：`findWorkspaceSessions` 先读头再决定是否
  `summarizeSessionLog`（只为 cwd 命中本 run/workspace 的日志付整份代价）
- `tests/lib/evidence/session-log-cost.spec.mjs`：具名回归
- `openspec/changes/archive/2026-12-01-session-head-read-bounded/`：fix change（`skip_specs`，conforms
  `run/evidence::Trace projection identifies Lead preset and child sessions with portable paths`）
- 未并组：候选数量上界的契约问题仍在
  [_backlog/issues/2026-12-01-session-child-discovery-contract.md](../../issues/2026-12-01-session-child-discovery-contract.md)
