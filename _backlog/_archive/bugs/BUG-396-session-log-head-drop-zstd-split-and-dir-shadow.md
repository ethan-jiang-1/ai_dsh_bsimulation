---
status: 已修
opened: 2026-12-03
severity: P2
fix: session-log-resilience-and-bsim-home
review: agent
reviewed: 2026-12-02
reviewer: subagent:b99fcc3d-271d-4447-a8b7-42375fdb621b
review_note: independent review PASS; backlog:prove-red BUG-396 RED then GREEN
---

# BUG-396: session-log.mjs drops trailing-newline-free head events, splits zstd headers/UTF-8 across frames, and lets dirs shadow valid logs

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C3（`runtime/explore/c3-r2-2026-12-02/`）。

## 症状

`packages/bizsim-pack/src/lib/session-log.mjs` 存在 4 处确定性解析与目录查找缺陷：
1. **`forEachSessionHeadEvent` 漏掉末尾 `carry` 刷新导致 cockpit 与 trace 结论分叉**：对无尾部 `\n` 的 1 行子代理日志，`childSessionsForRun`（`bsim trace`）找到 1 个子代理，而 `listChildSubagents`（`/bizsim/projection?detail=process`）返回 **`[]`**；2 行日志缺少尾部 `\n` 时丢掉 `subagent/descriptor`（退化为 `mode: "unknown"`）。
2. **跨 zstd 帧边界损坏**：`readSessionHeader` 未跨帧 carry 导致跨两帧的 header 返回 `null`；`forEachSessionEvent` 的 `.zstd` 分支未用 `StringDecoder('utf8')`（`.jsonl` 分支有用），跨帧切分的多字节中文被破坏（`"商业模拟结论：通过"` → `"业模拟结论：通过"`）。
3. **目录遮挡合法日志**：`resolveSessionLog` 只查 `fs.existsSync(candidate)` 不查 `isFile()`，导致同名目录 `session.v4.jsonl.zstd`（`EISDIR`）遮挡同目录下合法的 `session.v4.jsonl`。
4. **空目录遮挡真实会话**：`findSessionDir` 返回靠前 group 中的空目录 `--000-empty--/<sessionId>`（`resolvedLog: null`），遮挡 `--zzz-real--/<sessionId>` 中的真实日志。

预期行为出处：`openspec/specs/run/evidence/spec.md` §Session-log adapter & §Child-session discovery；`openspec/specs/cockpit/projection/spec.md`。

## 根因

- **trigger**：子代理日志无尾部 `\n`、多帧 zstd 将 `session` header 或多字节 UTF-8（中文）切在帧边界、会话目录下存在同名目录 `session.v4.jsonl.zstd`、或靠前 group 存在空目录 `<sessionId>`。
- **mechanism**：`packages/bizsim-pack/src/lib/session-log.mjs` 中：(1) `forEachSessionHeadEvent` 结束时未刷新末尾 `carry` 缓冲；(2) `forEachSessionEvent` 的 `.zstd` 分支直接 `.toString('utf8')` 而未使用 `StringDecoder('utf8')`，且 `readSessionHeader` 未跨 zstd 帧拼接 `carry`；(3) `resolveSessionLog` 仅调用 `fs.existsSync` 而未验证 `isFile()`；(4) `findSessionDir` 命中首个存在的空目录即返回而不优先选择包含有效日志的目录。
- **symptom**：无尾换行子代理日志在 `listChildSubagents` 中消失或丢 `mode`；跨 zstd 帧中文损坏且跨帧 header 返回 `null`；同名目录触发 `EISDIR` 遮挡合法 `.jsonl`；靠前空目录遮挡真实会话日志。

## 复现

```sh
node --test --test-name-pattern="session-log handles missing trailing newline, cross-frame zstd header and UTF-8, directory shadow, and empty-group shadow" tests/lib/evidence/session-log.spec.mjs
# 未修前：无尾换行 1 行子代理在 listChildSubagents 返回 0；跨帧 CJK 损坏；跨帧 header=null；同名目录遮挡返回 EISDIR；空目录遮挡 resolvedLog=null
```

## 本该红的检查

- `session-log.spec.mjs` 未测无尾部换行的 head 事件、多帧 zstd CJK UTF-8 切分与同名目录/空目录遮挡。

## 修复编组

- 编组: cluster
- 共同契约: 会话存储查找与流式解析层（`session-log.mjs`、`trace.mjs`）必须统一遵循 `BSIM_HOME > DSH_HOME`、正确处理跨帧/无尾换行/目录遮挡，并对不可读或损坏的 sessions root/group 局部降级而不崩溃
- 同组: BUG-392, BUG-393, BUG-356
- 不并组: BUG-345 (contract delta on legacy bucket fallback, held for user approval), BUG-346, BUG-347, BUG-394, BUG-395 (bounded head reads & hot-path throttling, handled in C4b)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs :: session-log handles missing trailing newline, cross-frame zstd header and UTF-8, directory shadow, and empty-group shadow`
- 边界条件: 逐一断言：(1) 无尾部 `\n` 的 1 行与 2 行子代理日志在 `listChildSubagents` 保留完整 `sessionId`/`mode`/`role`；(2) 跨两帧 zstd 切分的 `session` header 与多字节中文文本完整解析零乱码；(3) `session.v4.jsonl.zstd` 目录被跳过并回退读取同目录 `session.v4.jsonl`；(4) `--000-empty--/<id>` 不遮挡 `--zzz-real--/<id>` 中的真实日志。

## 红绿证据

- 先红: `node --test --test-name-pattern="session-log handles missing trailing newline, cross-frame zstd header and UTF-8, directory shadow, and empty-group shadow" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`AssertionError: both trailing-newline-free children must be listed: 1 !== 2`)
- 后绿: 同一命令 -> pass (1/1); evidence/publish/PEV 套件 98/98 pass
- 变异: `pnpm backlog:prove-red BUG-396-session-log-head-drop-zstd-split-and-dir-shadow`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -295,11 +295,11 @@ function forEachSessionHeadEvent(logPath, visit) {
   let carry = '';
   let stopped = false;
   let consumed = 0;
-  const feed = (text, final = false) => {
+  const feed = (text) => {
     if (stopped) return;
     const lines = (carry + text).split('\n');
-    carry = final ? '' : (lines.pop() ?? '');
+    carry = lines.pop() ?? '';
     for (const line of lines) {
       if (stopped) return;
       if (!line.trim()) continue;
       let event;
@@ -318,21 +318,17 @@ function forEachSessionHeadEvent(logPath, visit) {
   // The head is all this reader may pay for: a candidate log is one of thousands on
   // a developer's home (BUG-335 measured ~4.3 GB of session history), and reading
   // each one whole to look at its first events is what made `bsim trace` take minutes.
   if (!/\.zstd$/.test(logPath)) {
-    const decoder = new StringDecoder('utf8');
-    feed(decoder.write(readHeadBytes(logPath, META_HEAD_BYTES).buf));
-    if (!stopped) feed(decoder.end(), true);
+    feed(readHeadBytes(logPath, META_HEAD_BYTES).buf.toString('utf8'));
     return;
   }
   if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable');
   const { buf: raw, frames } = readHeadFrames(logPath, META_HEAD_BYTES);
   if (!frames) throw new Error('bad zstd framing');
-  const decoder = new StringDecoder('utf8');
   for (const [start, end] of frames) {
     if (stopped || consumed >= META_HEAD_BYTES) break;
-    const text = decoder.write(zlib.zstdDecompressSync(raw.subarray(start, end)));
+    const text = zlib.zstdDecompressSync(raw.subarray(start, end)).toString('utf8');
     consumed += text.length;
     feed(text);
   }
-  if (!stopped) feed(decoder.end(), true);
 }
```

## 修复关联

- 修复 change：`session-log-resilience-and-bsim-home`
- 落地系统路径：`packages/bizsim-pack/src/lib/session-log.mjs`
- 回归测试：`tests/lib/evidence/session-log.spec.mjs`
- 删掉了哪份事实副本或调用者义务：统一为 `forEachSessionEvent`/`forEachSessionHeadEvent`/`readSessionHeader` 补齐 `StringDecoder('utf8')`、跨帧 `carry` 与 EOF 刷新，并在 `resolveSessionLog`/`findSessionDir` 强制 `isFile()` 与有日志目录优先，消除解析分叉与遮挡。
