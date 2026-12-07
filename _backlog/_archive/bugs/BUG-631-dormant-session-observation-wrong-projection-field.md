---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-viewer-host-link-and-session-isolation
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-631: findPersistedBinding reads removed projectionValues field instead of DSH 0.2.2 projections.values

## 症状

在 DSH `0.2.2-rc.5` 下对已退出内存、仅存于持久化的休眠会话调用 `resolveSessionRun(ctx, sessionId)`（进而影响 `GET /bizsim/projection?session=...` 与 `POST /bizsim/cases` 返回 `currentRun`）时，若日志 `events` 尚未包含显式 `working-directory/change` 事件而仅靠投影基线恢复工作目录，`resolveSessionRun` 无法识别绑定目录，错误返回无绑定/错误结果。

违反 `openspec/specs/cockpit/projection/spec.md`「Single host projection store stays read-only and race-safe」与「Cases hub lists, groups, previews, and opens cases read-only」（`currentRun` 绑定识别）。

## 根因

- Trigger：对冷持久化会话（`agents.get(sessionId)` 为空）调用 `resolveSessionRun`，通过 `ctx.sessionQuery.observeSession(sessionId)` 读取 `SessionObservation`。
- Mechanism：DSH `0.2.2` 的 `SessionObservation` 将投影快照放在 `observed.projections?.values?.workingDirectory`（`vendor/dsh/packages/session-query/session-query/src/observation.ts`），而 `packages/bizsim-pack/src/host/workspace.mjs` 的 `findPersistedBinding(observed, workspace)` 仍只读取已废弃字段 `observed?.projectionValues?.workingDirectory`。
- Owner：`packages/bizsim-pack/src/host/workspace.mjs`（`findPersistedBinding`）。
- Boundary：当 `events` 存在显式 `working-directory/change` 事件时仍以最新事件 `change.data.cwd` 优先；当 `workingDirectory` 等于 `workspace` 本身时仍返回 `null`；同时兼容旧测试形参 `projectionValues`。
- Checked rejected：`R-001`（不修改 `vendor/dsh/`）。

## 复现

1. 构造 `agents.get('s-dormant')` 为空、`sessionQuery.observeSession('s-dormant')` 返回 `{ header: { id: 's-dormant', cwd: ws }, events: [], projections: { values: { workingDirectory: caseDir } } }`；
2. 调用 `resolveSessionRun(ctx, 's-dormant')`，观察返回 `null`/`error` 而非 `{ run: caseDir, source: 'binding' }`。

## 本该红的检查

`tests/lib/host/host-workspace.spec.mjs` 测试休眠 `observeSession` 夹具时使用了旧版 `projectionValues` 或带事件的夹具，未按 DSH `0.2.2` 真实 `SessionObservation`（`projections.values`）形态测试（契约字段漂移）。

## 修复编组

- 编组: cluster
- 共同契约: 宿主与客户端的案件会话关联、休眠恢复读取及只读查看器生命周期必须严格隔离，只读查看器永不篡改案件归属或泄漏孤儿会话
- 同组: BUG-630, BUG-632

## 修好判据

- 永久回归: tests/lib/host/host-workspace.spec.mjs :: resolveSessionRun reads DSH 0.2.2 SessionObservation.projections.values.workingDirectory when events omit working-directory/change
- Boundary：显式 `working-directory/change` 事件仍覆盖基线；`workingDirectory === workspace` 时不视为运行目录绑定。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="resolveSessionRun reads DSH 0.2.2 SessionObservation" tests/lib/host/host-workspace.spec.mjs` -> FAIL (`undefined !== '.../runs/case-dormant-proj'`)
- 后绿: 同一命令 -> pass (`tests 1, pass 1, fail 0`)
- 变异: `pnpm backlog:prove-red BUG-631-dormant-session-observation-wrong-projection-field`

```diff
--- a/packages/bizsim-pack/src/host/workspace.mjs
+++ b/packages/bizsim-pack/src/host/workspace.mjs
@@ -308,10 +308,7 @@
 function findPersistedBinding(observed, workspace) {
   const events = Array.isArray(observed?.events) ? observed.events : [];
   const change = events.findLast((event) => event?.type === 'working-directory/change');
-  const raw = change?.data?.cwd
-    ?? observed?.projections?.values?.workingDirectory
-    ?? observed?.projectionValues?.workingDirectory
-    ?? null;
+  const raw = change?.data?.cwd ?? observed?.projectionValues?.workingDirectory ?? null;
   const target = canonicalOrNull(raw);
   if (!target || target === canonicalOrNull(workspace)) return null;
   return path.resolve(String(raw));
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/host/workspace.mjs`, `tests/lib/host/host-workspace.spec.mjs`
