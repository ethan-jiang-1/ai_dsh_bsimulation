---
status: 已修
opened: 2026-12-02
severity: P2
fix: session-log-resilience-and-bsim-home
review: agent
reviewed: 2026-12-02
reviewer: subagent:b99fcc3d-271d-4447-a8b7-42375fdb621b
review_note: independent review PASS; backlog:prove-red BUG-356 RED then GREEN
---

# BUG-356: one unreadable or looping session group makes bsim trace --orphans exit 2 with no output

## 症状

`trace --orphans` 的 group 循环里，`insidePath(root, groupDir)` / `fs.statSync(groupDir)` / `fs.readdirSync(groupDir)`
没有 try/catch（session 级读取是有保护的：`catch { /* an unreadable log is invisible here, not fatal */ }`）。
于是**一个坏 group** 把整个扫描打断：`bsim: cannot scan sessions: …`、**exit 2、stdout 为空**，几千份可读会话的结果全丢。

一份 home 只放一个坏条目，实测矩阵：

| group 条目 | exit | stderr |
|---|---|---|
| dangling symlink | 0 | （containment 静默跳过） |
| 普通文件 | 0 | （静默跳过） |
| **符号链接环** | **2** | `bsim: cannot scan sessions: G18: symlink cycle while resolving <home>/sessions/--loop-group--` |
| **目录 chmod 000** | **2** | `bsim: cannot scan sessions: EACCES: permission denied, scandir '<home>/sessions/--locked-group--'` |
| session 目录是 symlink | 0 | （静默跳过） |

契约出处：作战卡 C3 的 Oracle「坏日志只能跳过并给出可读告警，不能让整条命令失败或卡住」。这里是坏 **group**，同一份代码里 session 级策略是"跳过"、group 级却升级为致命，粒度不一致；`findWorkspaceSessions(runDir, { includeUnreadable })` 的参数也说明作者本意是"能列的都列"。

同族：BUG-345、BUG-346、BUG-347（同一"会话扫描"家族的读取边界/容错）。

## 根因

- **trigger**：`$DSH_HOME/sessions/` 下存在任意一个符号链接环 group（`G18`）或 `chmod 000` 不可读 group（`EACCES`），此时运行 `findWorkspaceSessions`（`bsim trace --orphans`）。
- **mechanism**：`packages/bizsim-pack/src/lib/trace.mjs::findWorkspaceSessions` 在内层 session 循环做了异常隔离，但外层 group 循环对 `insidePath(root, groupDir)`、`fs.statSync(groupDir)` 和 `fs.readdirSync(groupDir)` 未包 `try/catch`。
- **symptom**：单个坏 group 抛出未捕获 `GrammarError G18` 或 `EACCES`，直接中断整个 `--orphans` 扫描（exit 2、stdout 为空），丢失其余所有健康 group 的可读会话。

## 复现

```sh
node --test --test-name-pattern="findWorkspaceSessions skips looping symlink and unreadable session groups without losing healthy sessions" tests/lib/evidence/session-log.spec.mjs
# 未修前：存在符号链接环或 chmod 000 group 时 findWorkspaceSessions 直接抛 G18 / EACCES
```

## 本该红的检查

- **坏 home 矩阵**：C3 的差分只覆盖"坏日志"，没有"坏 group"这一格；`trace --orphans` 没有部分输出断言。
- **粒度一致**：同一函数里 session 级跳过、group 级致命，没有测试把这个差异钉住。

## 修复编组

- 编组: cluster
- 共同契约: 会话存储查找与流式解析层（`session-log.mjs`、`trace.mjs`）必须统一遵循 `BSIM_HOME > DSH_HOME`、正确处理跨帧/无尾换行/目录遮挡，并对不可读或损坏的 sessions root/group 局部降级而不崩溃
- 同组: BUG-392, BUG-393, BUG-396
- 不并组: BUG-345 (contract delta on legacy bucket fallback, held for user approval), BUG-346, BUG-347, BUG-394, BUG-395 (bounded head reads & hot-path throttling, handled in C4b)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs :: findWorkspaceSessions skips looping symlink and unreadable session groups without losing healthy sessions`
- 边界条件: 在同一个 `$DSH_HOME/sessions/` 下同时放入符号链接环 group、`chmod 000` group 与健康 group，断言 `findWorkspaceSessions` 不抛错并完整返回健康 group 中的会话。

## 红绿证据

- 先红: `node --test --test-name-pattern="findWorkspaceSessions skips looping symlink and unreadable session groups without losing healthy sessions" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`Error [GrammarError]: G18: symlink cycle while resolving .../sessions/--001-loop-b--`)
- 后绿: 同一命令 -> pass (1/1); evidence/publish/PEV 套件 98/98 pass
- 变异: `pnpm backlog:prove-red BUG-356-trace-orphans-fails-on-one-bad-session-group`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/trace.mjs
+++ b/packages/bizsim-pack/src/lib/trace.mjs
@@ -333,20 +316,20 @@ export function findWorkspaceSessions(runDir, { includeUnreadable = false } = {}
   // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
   for (const group of fs.readdirSync(root)) {
     const groupDir = path.join(root, group);
-    let sessionIds;
-    try {
-      // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
-      if (!insidePath(root, groupDir) || !fs.statSync(groupDir).isDirectory()) continue;
-      // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions entries
-      sessionIds = fs.readdirSync(groupDir);
-    } catch (error) {
-      if (isSessionProbeError(error)) continue;
-      throw error;
-    }
-    for (const id of sessionIds) {
+    // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions group dirs
+    if (!insidePath(root, groupDir) || !fs.statSync(groupDir).isDirectory()) continue;
+    // bizsim-lint-allow no-raw-case-fs: scans external $DSH_HOME/sessions entries
+    for (const id of fs.readdirSync(groupDir)) {
       const dir = path.join(groupDir, id);
-      const stat = statContainedSessionDir(root, dir);
-      if (!stat) continue;
+      if (!insidePath(root, dir)) continue;
+      let stat;
+      try {
+        // bizsim-lint-allow no-raw-case-fs: inspects external $DSH_HOME/sessions entry
+        stat = fs.statSync(dir);
+      } catch {
+        continue;
+      }
+      if (!stat.isDirectory()) continue;
       const log = resolveSessionLog(dir);
       if (!log) continue;
       try {
```

## 修复关联

- 修复 change：`session-log-resilience-and-bsim-home`
- 落地系统路径：`packages/bizsim-pack/src/lib/trace.mjs`
- 回归测试：`tests/lib/evidence/session-log.spec.mjs`
- 删掉了哪份事实副本或调用者义务：在 `findWorkspaceSessions` 的 group 循环补齐与内层 session 一致的容错边界，跳过环链接与无权限 group 而保留其余健康会话。
