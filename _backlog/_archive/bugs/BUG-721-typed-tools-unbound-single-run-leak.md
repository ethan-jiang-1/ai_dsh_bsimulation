---
status: 已修
opened: 2026-12-13
severity: P0
fix: host-typed-tools-and-calc-hardening
family: host-typed-tool-and-calc-boundary
review: agent
reviewed: 2026-12-13
reviewer: subagent:4ecbdb3a-4f42-43ed-8d49-16316b5d35db
review_note: backlog:prove-red BUG-721-typed-tools-unbound-single-run-leak RED then GREEN
---

# BUG-721: Unbound Lead session on single-unowned-case workspace exposes and mutates unrelated case via BizSim typed tools

## 症状

在仅含 1 个未认领案件（`state.session_id === null`，例如 CLI `bsim init` / `bsim import` / `bsim adopt` / `bsim migrate-case` 生成）的项目工作区 `ws` 上，一个**尚未绑定任何案件**的 `lead` 会话（`session.header.cwd === ws`、`workingDirectory === ws`）调用 `ctx.tools.resolve()` 时，会暴露全部 3 个宿主 Typed Tools（`['bizsim_calc', 'bizsim_state', 'bizsim_check']`），且执行 `bizsim_calc({ write: true })` 会直接修改该无关案件目录下的 `scenarios/timeseries.json` 或 `scenarios/model.json`。

这直接违反 `openspec/specs/platform/host-boundary/spec.md` §"The host half registers Lead-only case-scoped BizSim typed tools"：
> "WHEN a worker preset (`analyst`, `critic`, `panelist`, `validator`), an unknown preset, or **a session without an active case directory** resolves or calls any BizSim typed tool
> THEN the `when` predicate omits all three tools from resolved schemas
> AND direct execution against the registered tools is rejected by the monotonic `ctx.tools.guard()` with `BIZSIM_TOOL_ROLE_DENIED`"

以及 `openspec/rejected/run.md` (`R-020`) 与 `openspec/specs/run/protocol/spec.md` 的显式会话-案件绑定边界。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：项目工作区 `<ws>/runs/` 中恰好存在 1 个 `session_id: null` 的未认领案件，且当前 `lead` 会话处于工作区根目录（未通过 `/bizsim/session/enter` 或 `workingDirectory.set()` 绑定案件，也非 `session_id` 属主）。
2. Mechanism：`packages/bizsim-pack/src/host/typed-tools.ts` 的 `isLeadActiveCase` 与 `requireActiveRunDir` 直接调用 `packages/bizsim-pack/src/host/workspace.ts` 中的 `sessionDirectoryOf(ctx, agent)`；而 `sessionDirectoryOf` 在 `workingDirectory.get(session)` 为工作区根而非运行目录时，回落到 `resolveRunForSession(session, { workingDirectory })` 且默认使用 `allowSingle: true`。于是 `resolveRunForSession` 通过 `source: 'single'` 把唯一未认领案件当作该会话的活动案件返回，导致 `when` 与 `tools.guard` 双双放行。
3. Boundary：已显式绑定案件（`workingDirectory.get(session)` 指向合法 runDir）或 `state.session_id === sessionId` 归属当前会话的 `lead` 会话必须继续可见并可调用这 3 个工具；worker 预设与 `subagent` 会话仍必须拒绝；只读历史预览会话的隔离另由 `BUG-722` 覆盖。遵守 `R-020`（禁止兼容 `cwd === run` 作为新建会话路径，也不得退回到进程全局状态 `R-007`）。
4. Falsifier：若对未绑定会话改用严格活动案件判定（仅认可有效 `workingDirectory` 绑定或明确归属该会话的案件、拒绝 `source: 'single'`），则上述工作区上未绑定 `lead` 会话的 `tools.resolve()` 应为空且 `bizsim_calc` 应返回 `BIZSIM_TOOL_ROLE_DENIED`。

## 复现

在工作区根目录激活 Node 24（`nvm use`）并执行以下真实 DSH `ToolsService` + `packages/bizsim-pack/lib/index.js` + CLI `bsim init` 最小复现：
1. 用 `node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace <ws> --bp tests/fixtures/bp/sample.md --type quick_review --slug unowned --method multi-period-cashflow` 创建 1 个 `session_id: null` 案件并写入 `basis/basis.json` 与未计算的 `scenarios/timeseries.json`；
2. 启动真实 `Context` + `testkit.mountAgentLoopTestDependencies` + `packages/bizsim-pack/lib/index.js`，创建 `cwd: ws`、`workingDirectory = ws`、`agentPresets = 'lead'` 的未绑定会话 `session-unbound`；
3. 执行 `ctx.tools.resolve()` 与 `ctx.tools.execute({ name: 'bizsim_calc', arguments: { write: true } })`。

实测观测输出（2026-12-13 在打包产物 `lib/index.js` 验证通过）：
```text
[PROBE 1 - Unbound Lead on 1-unowned-case ws] {
  tools: [ 'bizsim_calc', 'bizsim_state', 'bizsim_check' ],
  isError: false,
  mutatedUnrelatedCase: true,
  writtenPath: 'scenarios/timeseries.json'
}
```
期望输出：`tools: []`，`ctx.tools.guard()` 返回 `isError: true` 且错误码为 `BIZSIM_TOOL_ROLE_DENIED`，`scenarios/timeseries.json` 未被修改。

## 本该红的检查

`tests/lib/host/host-typed-tools.spec.ts` 仅用 `emptyWs`（0 个案件）测试“未绑定工作区”情景，并且用旧式 `{ cwd: runDir }` 构造绑定案件，完全漏测了真实工作区存在 1 个 CLI/导入生成的 `session_id: null` 案件时未绑定 `lead` 会话（`cwd: ws`, `workingDirectory: ws`）落入 `resolveRunForSession` `allowSingle: true` 分支的情况。

## 修复编组

- 编组: cluster
- 共同契约: Lead-only host typed tools and case calculation execution enforce explicit writable non-viewer non-foreign case binding (R-020), canonical locked/pack-verified/non-terminal write-back (R-019/R-028), and schema-faithful cross-method explain_ref dispatch.
- 同组: BUG-721, BUG-722, BUG-723, BUG-726
- 不并组: BUG-724/725/727/728/729/730/731 (belong to multi-period-cashflow-contract-hardening)
- 落地顺序: 1/2

## 修好判据

- 永久回归: tests/lib/host/host-typed-tools.spec.ts :: unbound Lead session on workspace with one unowned case hides and denies BizSim typed tools
- 边界要求：未绑定会话调用 `bizsim_calc`/`bizsim_state`/`bizsim_check` 须被 `when` 隐藏且被 `ctx.tools.guard()` 以 `BIZSIM_TOOL_ROLE_DENIED` 拒绝；同时 `/bizsim/projection` 或既有的显式 `workingDirectory.set()` 已绑定 Lead 会话行为不退化。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node -t "unbound Lead session on workspace with one unowned case hides and denies BizSim typed tools" tests/lib/host/host-typed-tools.spec.ts` -> failed: `AssertionError: unbound Lead must not see bizsim_calc via single-run fallback: expected true to equal false`
- 后绿: 同一命令 -> pass (plus 7-file host/method/surface specs 61/61 pass)
- 变异: `pnpm backlog:prove-red BUG-721-typed-tools-unbound-single-run-leak`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/workspace.ts
+++ b/packages/bizsim-pack/src/host/workspace.ts
@@ -701,7 +701,7 @@ export function activeLeadCaseDirOf(ctx: HostWorkspaceContext | null | undefined,
   if (typeof header?.cwd !== 'string' || header.cwd.trim() === '' || isRunDir(header.cwd)) return null
   const rawService = hostService(ctx, 'workingDirectory')
   const service = isRecord(rawService) ? (rawService as WorkingDirectoryService) : null
-  const resolved = resolveRunForSession(session, { workingDirectory: service, allowSingle: false })
+  const resolved = resolveRunForSession(session, { workingDirectory: service, allowSingle: true })
   if (typeof resolved.run !== 'string' || resolved.run === '') return null
   const resolvedRun = path.resolve(resolved.run)
   if (lstatOrNull(resolvedRun)?.isSymbolicLink() || !runInsideWorkspace(resolvedRun, header.cwd)) return null
```

## 修复关联

- `packages/bizsim-pack/src/host/typed-tools.ts`
- `packages/bizsim-pack/src/host/workspace.ts`
- `tests/lib/host/host-typed-tools.spec.ts`
- `openspec/specs/platform/host-boundary/spec.md`
- `openspec/rejected/run.md`
