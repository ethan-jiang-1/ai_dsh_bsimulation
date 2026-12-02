---
status: 已修
opened: 2026-12-03
severity: P2
fix: session-log-resilience-and-bsim-home
review: agent
reviewed: 2026-12-03
reviewer: subagent:b99fcc3d-271d-4447-a8b7-42375fdb621b
review_note: independent review PASS; backlog:prove-red BUG-392 RED then GREEN
---

# BUG-392: findSessionDir/describeSessionLookup throw uncaught EACCES/ENOTDIR on unreadable or file sessions dir, crashing detail=process (HTTP 400), bsim trace, and bsim publish

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C3（`runtime/explore/c3-r2-2026-12-02/`）。注：区别于 `BUG-356`（仅 `trace --orphans` 扫描 group）与 `BUG-381`（路由 query 路径）；此处案件本身 100% 健康可读，崩溃源来自 `$DSH_HOME/sessions/`。

## 症状

当 `$DSH_HOME/sessions` 为 `chmod 000`（`EACCES`）或普通文件（`ENOTDIR`）、或链接的会话目录为 `chmod 000`、或靠前 group 下存在与 `<sessionId>` 同名的普通文件遮挡真实会话目录时：
1. **活宿主 `GET /bizsim/projection?run=<healthy-run>&detail=process` 返回 HTTP 400**（`{"error":"EACCES/ENOTDIR: ..."}`）并在 `bizsim-host.jsonl` 记 `bizsim:cockpit` warn（违背 `buildProcessDetail` 对可读案件绝不抛错的契约）。
2. **`bsim trace <run> --json` 退出码 2 且 stdout 为空**——即使在拥有合法冻结 `logs/session-summary.json` 的已关闭案件上也崩溃而不回退冻结摘要。
3. **`bsim publish <closed-run>` 退出码 2 抛裸 `ENOTDIR` 且不写 `publish | FAIL` 审计行**。
4. **`bsim check <run> --gate trace` 输出 `gate crashed: EACCES/ENOTDIR`**。

预期行为出处：`openspec/specs/cockpit/projection/spec.md`、`openspec/specs/run/evidence/spec.md`、`packages/bizsim-pack/src/cockpit/process.mjs`（"never throws for a readable bundle"）、作战卡 C3 Oracle。

## 根因

- **trigger**：`$DSH_HOME/sessions` 为 `chmod 000`（`EACCES`）或普通文件（`ENOTDIR`）、或链接会话目录为 `chmod 000`、或靠前 group 存在与 `<sessionId>` 同名的普通文件。
- **mechanism**：`packages/bizsim-pack/src/lib/session-log.mjs` 中 `findSessionDir`、`unsupportedIn`、`realChildDirs` 和 `describeSessionLookup` 直接调用 `fs.readdirSync` 且只做 `fs.existsSync`（未检 `isDirectory()`、未捕获 `EACCES`/`ENOTDIR`/`ELOOP`/`ENAMETOOLONG`）。异常沿 `describeSessionLookup` / `listChildSubagents` / `hasSessionLog` 冒泡，击穿 `buildProcessDetail`、`traceRun`/`traceFacts`、`publishRun`（跳过 `publish | FAIL` 审计写入）与 `checkTrace`。
- **symptom**：健康可读案件在宿主机 `$DSH_HOME/sessions` 不可读时：`detail=process` 返回 HTTP 400、`bsim trace` 崩且不回退冻结摘要、`bsim publish` 抛裸 `ENOTDIR`/`EACCES` 且不写 `logs/checks.md`、`bsim check --gate trace` 报 `gate crashed`。

## 复现

```sh
node --test --test-name-pattern="unreadable or non-directory sessions root degrades cleanly across process detail, trace, publish, and trace gate" tests/lib/evidence/session-log.spec.mjs
# 未修前：findSessionDir/describeSessionLookup 抛出未捕获 EACCES/ENOTDIR，击穿 detail=process / trace / publish / checkTrace
```

## 本该红的检查

- `session-log.mjs` 与 `process.mjs` 缺少对 `chmod 000` / 普通文件 `$DSH_HOME/sessions` 以及同名普通文件遮挡的负向回归测试。

## 修复编组

- 编组: cluster
- 共同契约: 会话存储查找与流式解析层（`session-log.mjs`、`trace.mjs`）必须统一遵循 `BSIM_HOME > DSH_HOME`、正确处理跨帧/无尾换行/目录遮挡，并对不可读或损坏的 sessions root/group 局部降级而不崩溃
- 同组: BUG-393, BUG-396, BUG-356
- 不并组: BUG-345 (contract delta on legacy bucket fallback, held for user approval), BUG-346, BUG-347, BUG-394, BUG-395 (bounded head reads & hot-path throttling, handled in C4b)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs :: unreadable or non-directory sessions root degrades cleanly across process detail, trace, publish, and trace gate`
- 边界条件: 分别测试 `$DSH_HOME/sessions` 为普通文件（`ENOTDIR`）、`chmod 000`（`EACCES`）、以及靠前 group 存在同名普通文件遮挡真实会话目录：断言 `buildProcessDetail` 不抛错、已冻结案件 `traceRun` 回退冻结摘要、`publishRun` 记录 `publish | FAIL` 审计行而非裸抛 `ENOTDIR`、`checkTrace` 返回结构化失败而非 `gate crashed`。

## 红绿证据

- 先红: `node --test --test-name-pattern="unreadable or non-directory sessions root degrades cleanly across process detail, trace, publish, and trace gate" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`Error: ENOTDIR: not a directory, scandir '.../sessions'` at `session-log.mjs::findSessionDir`)
- 后绿: 同一命令 -> pass (1/1); evidence/publish/PEV 套件 98/98 pass
- 变异: `pnpm backlog:prove-red BUG-392-session-lookup-crashes-on-unreadable-sessions-dir`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -42,23 +42,9 @@ export function sessionsRoot() {
 export function findSessionDir(sessionId, root = sessionsRoot()) {
-  if (!isSessionId(sessionId)) return null;
-  let groups;
-  try {
-    groups = fs.readdirSync(root);
-  } catch (error) {
-    if (isProbeFsError(error)) return null;
-    throw error;
-  }
-  let fallback = null;
-  for (const group of groups) {
+  if (!isSessionId(sessionId) || !fs.existsSync(root)) return null;
+  for (const group of fs.readdirSync(root)) {
     const dir = path.join(root, group, sessionId);
-    try {
-      if (!fs.statSync(dir).isDirectory() || !insidePath(root, dir)) continue;
-    } catch (error) {
-      if (isProbeFsError(error)) continue;
-      throw error;
-    }
-    if (resolveSessionLog(dir) || unsupportedIn(dir).length > 0) return dir;
-    if (fallback === null) fallback = dir;
+    if (!fs.existsSync(dir) || !insidePath(root, dir)) continue;
+    return dir;
   }
-  return fallback;
+  return null;
 }
```

## 修复关联

- 修复 change：`session-log-resilience-and-bsim-home`
- 落地系统路径：`packages/bizsim-pack/src/lib/session-log.mjs`
- 回归测试：`tests/lib/evidence/session-log.spec.mjs`
- 删掉了哪份事实副本或调用者义务：在 `session-log.mjs`（`findSessionDir`/`resolveSessionLog`/`unsupportedIn`/`realChildDirs`）统一收口 `isProbeFsError` 与 `isDirectory()` 校验，消除宿主机 `$DSH_HOME/sessions` 不可读或同名文件遮挡导致的跨入口崩溃。
