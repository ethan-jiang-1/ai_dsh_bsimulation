---
status: 已修
opened: 2026-12-03
severity: P2
fix: session-bounded-read-and-hotpath
review: agent
reviewed: 2026-12-02
reviewer: subagent:afa767e5-bc84-4a1b-b37b-4d968e8380d2
review_note: independent review PASS on 9f31eeca; backlog:prove-red BUG-395 RED then GREEN
---

# BUG-395: installSessionLink runs full zstd decompression synchronously on every session/event and floods warnings on subagent and corrupt logs

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C3（`runtime/explore/c3-r2-2026-12-02/`）。

## 症状

`installSessionLink(ctx)`（`packages/bizsim-pack/src/host/session-link.mjs`）同步订阅 DSH 热路径 `ctx.on('session/event', ...)`，不做事件类型过滤、不跳过子代理、不对 `warnPending` 去重，且通过 `attachSession`（`src/lib/trace.mjs`）调用全量解压 `summarizeSessionLog`：
1. **未绑定 Lead 会话（100 个事件，200-group 脏 home，~15 KiB zstd 日志）**：执行 **200 次 `readdirSync`**、**100 次全量 `.zstd` 解压**（读 2.93 MiB，同步阻塞主线程 **`366.78 ms`**）、打出 **100 条** `session.link.pending` 告警。
2. **裸 UUID 子代理会话（100 个事件）**：每次都进 `attachSession` 抛 `invalid session id`，打出 **100/100** 条告警。
3. **损坏/截断 Lead 日志（50 个事件）**：重复 **50/50** 次全扫描 + 解压失败 + 告警。
4. **正常大日志（20 MiB 解压体）单次 `attachSession`**：只为读前 2 个事件（`cwd` 与 `workingDirectory`）却全量解压整个 20 MiB 日志（`65.03 ms`）。

预期行为出处：`packages/bizsim-pack/src/host/session-link.mjs`（热路径不得阻塞或刷屏告警）；作战卡 C3 Oracle。

## 根因

- **trigger**：宿主热路径 `ctx.on('session/event', ...)` 连续收到未绑定 Lead 会话、裸 UUID 子代理会话或损坏 Lead 日志的大量事件，或 `attachSession` 验证大体积 Lead zstd 日志。
- **mechanism**：`packages/bizsim-pack/src/host/session-link.mjs::installSessionLink` 不跳过裸 UUID 子代理 ID，不按事件/状态对 `warnPending` 去重或节流，每次 `session/event` 均同步重跑 `attachSession`；且 `packages/bizsim-pack/src/lib/trace.mjs::attachSession` 调用全量解压 `summarizeSessionLog(lookup.log)` 仅为了读取日志头部的 `cwd` 与 `workingDirectory`。
- **symptom**：100 个事件触发 100 次全量 zstd 解压与 100 条重复 `session.link.pending` 告警；裸 UUID 子代理 100% 刷告警；大日志单次 `attachSession` 全量解压整份日志。

## 复现

```sh
node --test --test-name-pattern="installSessionLink skips subagent UUIDs, deduplicates pending warnings, and attachSession reads head metadata first" tests/lib/host/host-session-link.spec.mjs
# 未修前：裸 UUID 子代理 50/50 刷告警；损坏日志重复刷 50 条告警；带损坏尾部的大 zstd 日志在 attachSession 中全量解压失败
```

## 本该红的检查

- `session-link` 单测未断言多次 `session/event` 下的扫描/解压/告警次数上限与子代理跳过。

## 修复编组

- 编组: cluster
- 共同契约: 会话热路径与多 lane 扫描（`findWorkspaceSessions`、`loadBucketTree`、`checkPev`、`installSessionLink`/`attachSession`）必须通过有界头部读取、每运行缓存与热路径节流将 I/O 与解压量绑定在当前案件相关会话内，并对损坏 Lead 日志保持局部故障隔离
- 同组: BUG-346, BUG-347, BUG-394
- 不并组: BUG-345 (contract delta on legacy no-catalog bucket fallback, held for user approval), BUG-392, BUG-393, BUG-396, BUG-356 (lookup/parse resilience & BSIM_HOME, handled in C4a)

## 修好判据

- 永久回归: `tests/lib/host/host-session-link.spec.mjs :: installSessionLink skips subagent UUIDs, deduplicates pending warnings, and attachSession reads head metadata first`
- 边界条件: 断言：(1) 裸 UUID 子代理 50 次 `session/event` 产生 0 条告警；(2) 损坏日志 50 次 `session/event` 仅产出 1 条去重告警且不反复重扫同一未变化文件（`mtimeMs/size` 变化后自动恢复重连）；(3) 头部已含 `session` 与 `working-directory/change` 且尾部为 2 MiB 填充/截断的 zstd 日志经 `attachSession` 仅读头部即成功绑定。

## 红绿证据

- 先红: `node --test --test-name-pattern="installSessionLink skips subagent UUIDs, deduplicates pending warnings, and attachSession reads head metadata first" tests/lib/host/host-session-link.spec.mjs` -> FAIL (`AssertionError: bare-UUID subagent must not emit link warnings: 50 !== 0`)
- 后绿: 同一命令 -> pass (1/1); evidence/trajectory/PEV/session-link/module-surface 套件 93/93 pass
- 变异: `pnpm backlog:prove-red BUG-395-session-link-hot-path-full-decompress-and-subagent-flood`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/session-link.mjs
+++ b/packages/bizsim-pack/src/host/session-link.mjs
@@ -74,16 +74,13 @@ export function installSessionLink(ctx) {
     }
   };
 
-  /** @param {any} session @param {{ remember: boolean, event?: { type?: string } }} options */
-  const attempt = (session, { remember, event = undefined }) => {
+  const attempt = (session, { remember }) => {
     let claimedKey = null;
     let sessionId = null;
     let caseDir = null;
     try {
       sessionId = sessionIdOf(session);
-      // Skip bare-UUID child subagents and already-linked sessions immediately.
-      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || linked.has(sessionId)) return;
-      if (event && typeof event.type === 'string' && !LINK_TRIGGER_EVENTS.has(event.type)) return;
+      if (!sessionId || linked.has(sessionId)) return;
       caseDir = resolveRunForSession(session, { workingDirectory: workingDirectoryOf(ctx) }).run ?? null;
       if (!caseDir) {
         // The H0 case is created later in this same session. Do not settle:
```

## 修复关联

- 修复 change：`session-bounded-read-and-hotpath`
- 落地系统路径：`packages/bizsim-pack/src/host/session-link.mjs`、`packages/bizsim-pack/src/lib/trace.mjs`、`packages/bizsim-pack/src/lib/session-log.mjs`
- 回归测试：`tests/lib/host/host-session-link.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`installSessionLink` 直接过滤裸 UUID 子代理与非触发事件并对未变更坏日志按 `mtimeMs/size` 节流去重，`attachSession` 优先走 `readSessionHeader(..., { includeWorkingDirectory: true })` 有界头部校验。
