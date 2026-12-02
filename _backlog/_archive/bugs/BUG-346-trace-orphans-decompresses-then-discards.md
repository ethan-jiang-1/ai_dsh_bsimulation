---
status: 已修
opened: 2026-12-02
severity: P2
fix: session-bounded-read-and-hotpath
review: agent
reviewed: 2026-12-03
reviewer: subagent:afa767e5-bc84-4a1b-b37b-4d968e8380d2
review_note: independent review PASS on 9f31eeca; backlog:prove-red BUG-346 RED then GREEN
---

# BUG-346: bsim trace --orphans fully decompresses every same-workspace session before discarding it

## 症状

`trace --orphans` 的 `findWorkspaceSessions` 先用日志头判断 cwd 命中 workspace，**命中后立刻整份解压**（`summarizeSessionLog`），最后才用 `workingDirectory` 把它判为"属于别的 run"丢弃。而 `working-directory/change` 就在第一帧里。

数字（N=5000 的脏 home，100 MiB 会话日志）：

- 打开 5064 份日志 / 读入 **161.51 MiB**（大于 home 总字节，因为同 workspace 的 1015 份被读了第二遍）；
- CLI `bsim trace --orphans --json` 45.9 ms → **1302.4 ms（28×）**；
- 输出仍然一致（`count=0`）——纯成本，不改变结论。

我的独立复跑（N=1000）：`findWorkspaceSessions(run)` 打开 1015 份 / 31.18 MiB / 343.3 ms。

契约出处：同一仓库已有有界读 `forEachSessionHeadEvent`（32 events / 1MB），该路径没有用。

## 根因

- **trigger**：同一工作区下存在大量绑定到其他 run 的历史会话日志，调用 `findWorkspaceSessions`（`bsim trace --orphans`）。
- **mechanism**：`packages/bizsim-pack/src/lib/trace.mjs::findWorkspaceSessions` 仅用 `readSessionHeader` 过滤 `cwd`，随后立刻调用全量解压 `summarizeSessionLog(log)`，最后才检查 `summary.workingDirectory !== runKey` 将属于别的 run 的会话丢弃——而 `working-directory/change` 位于日志头部前几条事件中。
- **symptom**：`findWorkspaceSessions` 对大量属于其他 run 的同工作区日志执行整份 zstd 解压再丢弃，读字节数与耗时随历史日志大小暴涨，而输出结果完全不变。

## 复现

```sh
node --test --test-name-pattern="findWorkspaceSessions filters other-run workspace sessions from head metadata without full decompression" tests/lib/evidence/session-log-cost.spec.mjs
# 未修前：绑定到其他 run 的带损坏尾部的大 zstd 日志在 findWorkspaceSessions 中触发全量解压/失败而非仅读头部即过滤
```

## 本该红的检查

- **有界读**：`--orphans` 路径没有"先头部过滤、再决定是否整份解压"的断言。
- **计数**：没有以"读取字节数"为断言的性能回归面（wall time 受负载影响，不算）。

## 修复编组

- 编组: cluster
- 共同契约: 会话热路径与多 lane 扫描（`findWorkspaceSessions`、`loadBucketTree`、`checkPev`、`installSessionLink`/`attachSession`）必须通过有界头部读取、每运行缓存与热路径节流将 I/O 与解压量绑定在当前案件相关会话内，并对损坏 Lead 日志保持局部故障隔离
- 同组: BUG-347, BUG-394, BUG-395
- 不并组: BUG-345 (contract delta on legacy no-catalog bucket fallback, held for user approval), BUG-392, BUG-393, BUG-396, BUG-356 (lookup/parse resilience & BSIM_HOME, handled in C4a)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log-cost.spec.mjs :: findWorkspaceSessions filters other-run workspace sessions from head metadata without full decompression`
- 边界条件: 构造同工作区绑定到另一 run 的 zstd 会话（有效头帧含 `working-directory/change` + 2 MiB 损坏/填充尾部，或记录 `fs.readFileSync` 字节数），断言 `findWorkspaceSessions(runDir, { includeUnreadable: true })` 仅读头部即排除该其他 run 会话且绝不触发全量读取/解压，而当前 run 自身会话仍完整返回。

## 红绿证据

- 先红: `node --test --test-name-pattern="findWorkspaceSessions filters other-run workspace sessions from head metadata without full decompression" tests/lib/evidence/session-log-cost.spec.mjs` -> FAIL (`AssertionError: other-run zstd log must not be fully read/decompressed (got 1)`)
- 后绿: 同一命令 -> pass (1/1); evidence/trajectory/PEV/session-link/module-surface 套件 93/93 pass
- 变异: `pnpm backlog:prove-red BUG-346-trace-orphans-decompresses-then-discards`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/trace.mjs
+++ b/packages/bizsim-pack/src/lib/trace.mjs
@@ -378,20 +350,22 @@ export function findWorkspaceSessions(runDir, { includeUnreadable = false } = {}
       const log = resolveSessionLog(dir);
       if (!log) continue;
       try {
-        // Header + head working-directory first: discard sessions from another
-        // workspace or another run before paying for full decompression
-        // (BUG-335, BUG-346).
-        const { header, workingDirectory: headWorking, error: headError } = readWorkspaceHead(log);
+        // Header first: the whole home is scanned here, so the cheap provenance
+        // check must not summarize a transcript that belongs to another workspace
+        // (BUG-335: 4.3 GB of history made `bsim trace` take minutes).
+        let header = null;
         let summary = null;
-        let error = headError;
+        let error = null;
+        try {
+          header = readSessionHeader(log);
+        } catch (cause) {
+          error = cause.message;
+        }
         if (error && !includeUnreadable) continue;
         const headerCwd = header?.cwd;
         if (typeof headerCwd !== 'string') continue;
         const headerKey = canonicalPath(headerCwd);
         if (headerKey !== runKey && headerKey !== workspaceKey) continue;
-        if (headerKey !== runKey && typeof headWorking === 'string' && canonicalPath(headWorking) !== runKey) {
-          continue;
-        }
         try {
           summary = summarizeSessionLog(log);
         } catch (cause) {
```

## 修复关联

- 修复 change：`session-bounded-read-and-hotpath`
- 落地系统路径：`packages/bizsim-pack/src/lib/trace.mjs`、`packages/bizsim-pack/src/lib/session-log.mjs`
- 回归测试：`tests/lib/evidence/session-log-cost.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`findWorkspaceSessions` 复用 `readSessionHeader(log, { includeWorkingDirectory: true })` 在全量解压前直接过滤属于其他 run 的同工作区会话。
