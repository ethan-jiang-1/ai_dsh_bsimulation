---
status: 已修
opened: 2026-12-13
severity: P0
fix: host-typed-tools-and-calc-hardening
family: host-typed-tool-and-calc-boundary
review: agent
reviewed: 2026-12-13
reviewer: subagent:4ecbdb3a-4f42-43ed-8d49-16316b5d35db
review_note: backlog:prove-red BUG-722-typed-tools-readonly-viewer-mutates-foreign-case RED then GREEN
---

# BUG-722: Read-only viewer session (mode=view) is granted Lead typed tools and can mutate a foreign-owned case

## 症状

从 Cockpit `Cases` 以只读历史浏览模式（`POST /bizsim/session/enter` 传 `mode: 'view'`）打开一个已由其他会话（`state.session_id === 'session-owner-a'`）拥有的案件后，当前浏览会话 `session-viewer-b`（运行 `lead` 预设）在 `ctx.tools.resolve()` 中依然获得全部 3 个 Typed Tools（`['bizsim_calc', 'bizsim_state', 'bizsim_check']`），且执行 `bizsim_calc({ write: true })` 会以 `isError: false` 直接改写他人案件的 `scenarios/timeseries.json` 或 `scenarios/model.json`。

这违反：
- `openspec/specs/cockpit/ui/spec.md` §"Case session binding, viewer retirement, and new-case entry stay isolated"（只读浏览模式不得成为写入/劫持会话）；
- `openspec/rejected/run.md` (`R-020`: "open foreign runs strictly in read-only `mode: view`" / "hijacking an already-owned run (`state.session_id`) from a foreign session")；
- `openspec/specs/platform/host-boundary/spec.md`（Typed Tools 仅向有效活动案件 `lead` 开放）。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：一个外部浏览会话通过 `POST /bizsim/session/enter` 以 `mode: 'view'` 打开属于另一个 `session_id` 的案件，并在随后的对话或调试回合中解析/调用 Typed Tools。
2. Mechanism：`packages/bizsim-pack/src/host/workspace.ts` 的 `enterSession` 在 `mode === 'view'` 时调用 `markHostViewSession(ctx, sessionId)` 标记只读态，但同时调用 `workingDirectory.set(agent, run)` 把浏览会话的工作目录指向该案件以便 Cockpit 只读投影工作；而 `packages/bizsim-pack/src/host/typed-tools.ts` 的 `isLeadActiveCase` 与 `requireActiveRunDir` 仅判断 `resolveCallerPreset === 'lead'` 与 `sessionDirectoryOf !== null`，既不检查 `isHostViewSession(ctx, sessionId)`，也不校验 `sessionOwnerOf(runDir)` 是否与当前会话冲突（即案件已属他人）。
3. Boundary：同一会话真正拥有的案件（`state.session_id === sessionId` 或正常 `mode: 'bind'` 绑定案件）必须保留完整 Typed Tools；只读 `mode: 'view'` 的 Cockpit `/bizsim/projection`、`detail=studio` 等只读浏览仍须正常展示；遵守 `R-020` 与 `R-044`。
4. Falsifier：若在 `isLeadActiveCase` / 案件写入口显式拦截 `isHostViewSession(ctx, sessionId)` 以及 `state.session_id !== null && state.session_id !== currentSessionId` 的外部案件，则 `mode: 'view'` 浏览会话将不再看到或调用写工具，`mutatedForeignCase` 为 `false`。

## 复现

使用打包产物 `packages/bizsim-pack/lib/index.js` + 真实 DSH `ToolsService` + `POST /bizsim/session/enter`：
1. 创建工作区 `<ws>` 及案件 `<run>`，设 `state.session_id = 'session-owner-a'`，写入 `basis/basis.json` 与未计算的 `scenarios/timeseries.json`；
2. 创建 `lead` 预设会话 `session-viewer-b`（`cwd: ws`），向 `/bizsim/session/enter` 发送 `{ sessionId: 'session-viewer-b', run, mode: 'view' }`（返回 `200`）；
3. 对 `session-viewer-b` 调用 `ctx.tools.resolve()` 与 `ctx.tools.execute({ name: 'bizsim_calc', arguments: { write: true } })`。

实测观测输出（2026-12-13 验证通过）：
```text
[PROBE 2 - Read-only viewer mode=view on foreign-owned case] {
  enterStatus: 200,
  enterResp: '{"run":".../runs/case-unowned","retired":[]}',
  tools: [ 'bizsim_calc', 'bizsim_state', 'bizsim_check' ],
  isError: false,
  mutatedForeignCase: true
}
```
期望输出：`session-viewer-b` 处于只读 `mode: 'view'` 或目标案件属他人 `session_id` 时，`when` 不暴露 Typed Tools（至少严禁任何写入执行，或整体按非活动所有者拒绝 `BIZSIM_TOOL_ROLE_DENIED`），且他人案件文件零改动。

## 本该红的检查

`tests/lib/host/host-typed-tools.spec.ts` 从未构造通过 `/bizsim/session/enter` (`mode: 'view'`) 进入他人案件的 `viewer` 会话，也未校验 `isHostViewSession` 或跨会话 `state.session_id` 隔离。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-721
- 同组: BUG-721
- 不并组: BUG-724/725/727/728/729/730/731 (belong to multi-period-cashflow-contract-hardening)

## 修好判据

- 永久回归: tests/lib/host/host-typed-tools.spec.ts :: read-only viewer session on foreign-owned case denies BizSim typed tools and blocks writes
- 边界要求：属主会话 (`state.session_id === sessionId`) 与正常 `mode: 'bind'` 会话仍可正常使用 `bizsim_calc`/`bizsim_state`/`bizsim_check`；`/bizsim/projection` 只读视图在 `mode: 'view'` 下仍正常工作。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node -t "read-only viewer session on foreign-owned case denies BizSim typed tools and blocks writes" tests/lib/host/host-typed-tools.spec.ts` -> failed: `AssertionError: active-view-mode: viewer must not see bizsim_calc: expected true to equal false`
- 后绿: 同一命令 -> pass (plus 7-file host/method/surface specs 61/61 pass)
- 变异: `pnpm backlog:prove-red BUG-722-typed-tools-readonly-viewer-mutates-foreign-case`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/workspace.ts
+++ b/packages/bizsim-pack/src/host/workspace.ts
@@ -697,19 +697,13 @@ export function activeLeadCaseDirOf(ctx: HostWorkspaceContext | null | undefined,
   const sessionId = typeof header?.id === 'string' && header.id !== ''
     ? header.id
     : (typeof session.id === 'string' && session.id !== '' ? session.id : null)
-  if (sessionId === null || isHostViewSession(ctx, sessionId)) return null
+  if (sessionId === null) return null
   if (typeof header?.cwd !== 'string' || header.cwd.trim() === '' || isRunDir(header.cwd)) return null
   const rawService = hostService(ctx, 'workingDirectory')
   const service = isRecord(rawService) ? (rawService as WorkingDirectoryService) : null
   const resolved = resolveRunForSession(session, { workingDirectory: service, allowSingle: false })
   if (typeof resolved.run !== 'string' || resolved.run === '') return null
   const resolvedRun = path.resolve(resolved.run)
   if (lstatOrNull(resolvedRun)?.isSymbolicLink() || !runInsideWorkspace(resolvedRun, header.cwd)) return null
-  const stateRes = readJsonObject(resolved.run, 'state.json')
-  if (!stateRes.ok) return null
-  const owner = typeof stateRes.value.session_id === 'string' && stateRes.value.session_id !== ''
-    ? stateRes.value.session_id
-    : null
-  if (owner !== null && owner !== sessionId) return null
   return resolved.run
 }
```

## 修复关联

- `packages/bizsim-pack/src/host/typed-tools.ts`
- `packages/bizsim-pack/src/host/workspace.ts`
- `tests/lib/host/host-typed-tools.spec.ts`
- `openspec/specs/cockpit/ui/spec.md`
- `openspec/specs/platform/host-boundary/spec.md`
- `openspec/rejected/run.md`
