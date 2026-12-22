---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-964-trace-omits-unreadable-extra-child → RED then GREEN（反向补丁见下）。
---

# BUG-964: Trace gate omits catalogued children with a missing or unreadable log header

## 症状

实际 seeded `quick_review` 的已链接 Lead 日志 `subagent/catalog` 列出健康的 analyst、critic，以及第三个 `session-extra-0001`。第三个子会话在磁盘上存在但只有损坏的 `session.v4.jsonl.zstd`（`not a zstd frame`）。真实 `runGate(runDir,'trace')` 返回 `ok:true, errors:[], note:"child sessions: 2"`，真实 `bsim check <run> --gate trace` 退出 0 并输出 `PASS trace (child sessions: 2)`。同一条 catalog 子会话无日志文件、或日志 chmod 000 时也通过且仍只计 2 个。健康 analyst+critic baseline 正常通过；健康但 preset 为 `mystery` 的第三子会话反而正确失败 `agentPreset mystery is outside the role set`，证明 gate 处理 catalog 中第三项并非彻底失效。

违反 [Trace gate 合同：报告 linked Lead 的每个子会话、拒绝 unreadable child logs，并在 unreadable child session 时失败点名 unavailable child](../../openspec/specs/run/gates/spec.md#L113-L121)。由于额外子会话直接消失，用户看到的 `PASS trace`/`child sessions: 2` 遗漏了 catalog 已记录的孩子，也隐藏日志损坏。不是声称缺少必选 analyst/critic 也能通过：移除一个必需角色的可读日志仍会以 missing role 失败；这里假绿是额外 catalog child 被省略。

## 根因

`trace.ts` 的 `childSessionsForRun` 从 Lead catalog 取得候选后，若 `resolveSessionLog` 找不到日志直接 `continue`，若 `readSessionHeader` 抛出（坏帧、EACCES）则捕获后把 header 设 null，再因 `!header` `continue`。候选从未生成 child record；`gates/trace.ts` 只能从已返回 children 计算 unavailable、unknown 与 note count，因此不会报 `child session ... unavailable`，计数也少一个。只有读到了 header 之后 body 的 summarize 失败才被现有 unavailable 路径捕获；本卡触发点正好在它之前。

边界：真正不在 catalog 的无关 DSH session 不应被 SSE 扫描进本 run；正常 analyst/critic 仍通过；健康额外的 unknown-preset 子会话仍应点名；日志 body 不可读已会报 unavailable，继续保留。修复应对 catalog 中存在但无法读日志/header 的候选形成 unavailable record，沿用有界 catalog 来源，不把无关用户 session 算入。不能只增加总数而不给出错误归因。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针在隔离 `DSH_HOME` 用真实 `initRun`/`attachSession`、健康 Lead + analyst/critic + third catalog 子会话日志，先验证 baseline，再分别令 third 日志缺失、坏 zstd、chmod 000，调用真实 `runGate(dir,'trace')` 并另用真实 CLI `bsim check --gate trace`：

```sh
node --import tsx runtime/tmp/round4-hunt/gates3/trace-unreadable-child-probe.ts
```

`runtime/tmp/round4-hunt/gates3/trace-unreadable-child-probe.log` 与 `runtime/tmp/round4-hunt/gates3/lead-trace-unreadable-child.log`：

```text
baseline healthy analyst+critic                 ok=true, note=child sessions: 2
healthy third child preset mystery               ok=false, explicitly names child
catalogued third child, NO log file              ok=true, errors=[], note=2
catalogued third child, corrupt zstd log         ok=true, errors=[], note=2
catalogued third child, chmod 000 log            ok=true, errors=[], note=2
real CLI check --gate trace over corrupt-child   status=0, "PASS trace (child sessions: 2)"
```

坏日志实际存在文件，fixture 仅写隔离临时 DSH_HOME，不触碰全局 home 或 3080；未改产品文件。`chmod 000` 是在 owned temp 下验证权限不可读，并在清理前恢复。

## 本该红的检查

**缺失检查面：错误路径/枚举覆盖**。现有 trace 测试覆盖 body 截断/不可读 summary、缺必需角色、未知 preset，但没有把 catalog 里一个额外 child 的日志设为缺失、坏 header 或权限不可读；因此 `continue` 遗漏不会令测试红。回归应参数化 header 不可读、log absent/EACCES、正常 body-unavailable 和健康控制，断言错误点名该 child 且计数包含它，同时无关不在 catalog 的 session 仍不进入报告。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/evidence/trace.spec.ts` :: `trace gate rejects catalogued child with unreadable or missing log`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/evidence/trace.spec.ts` :: `trace gate rejects catalogued child with unreadable or missing log` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过。
- 变异: `pnpm backlog:prove-red BUG-964-trace-omits-unreadable-extra-child` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
index 8d26c525..16f66d39 100644
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -670,20 +670,12 @@ export function childSessionsForRun(runDir: string, leadSessionId: unknown): Chi
   const children: ChildSessionRecord[] = []
   for (const candidate of candidates) {
     const log = resolveSessionLog(candidate.dir)
-    const unavailableChild = (reason: string): ChildSessionRecord => ({
-      id: candidate.name, agentPreset: null, delegationDepth: null, label: null, unavailable: reason,
-      turnEnded: false, lastTurnOutcome: null, aborted: 0, hasAssistantText: false,
-    })
-    if (!log) {
-      children.push(unavailableChild('session log unavailable'))
-      continue
-    }
+    if (!log) continue
     let header: SessionEventRecord | null = null
     try {
       header = readSessionHeader(log)
-    } catch (cause) {
-      children.push(unavailableChild(errorMessageOf(cause)))
-      continue
+    } catch {
+      header = null
     }
     if (!header || header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue
     if (typeof header.cwd !== 'string') continue
```

## 修复关联

- `packages/bizsim-pack/src/lib/trace.ts` 的 `childSessionsForRun`、`resolveSessionLog`/`readSessionHeader` 错误处理；`packages/bizsim-pack/src/lib/gates/trace.ts` 的 `unavailable` 与 notes 消费。其它 session-log 列表/读取消费者同用该 resolver，可 sweep 但不另计。fix change: `2026-12-22-round4-contract-truth-remediation`。
