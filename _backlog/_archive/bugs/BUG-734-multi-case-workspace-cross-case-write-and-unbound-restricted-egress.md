---
status: 已修
opened: 2026-12-13
severity: P0
fix: host-write-egress-fence-coverage
family: host-write-egress-fence
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer6
review_note: carried card; pnpm backlog:prove-red BUG-734-multi-case-workspace-cross-case-write-and-unbound-restricted-egress RED then GREEN on the regenerated patch
---

# BUG-734: 多案件工作区中 host 拦截失效：跨案件写入兄弟案件 human/ANSWERS.json 与未绑定会话在受限案件工作区放行 web_fetch

## 症状

当同一工作区 `<ws>/runs/` 下存在多个案件（其中 `case-alpha` 的 `basis/sources.json` 含 `sensitivity: "restricted"`）时，真实 DSH `AgentLoop`（挂载 `packages/bizsim-pack/lib/index.js`）出现两处跨案件越界放行：
1. 绑定到 `case-unowned` 的会话调用 `write` 写入 `<ws>/runs/case-alpha/human/ANSWERS.json`，`answersWriteDecision` 未拦截，文件直接落盘；
2. 停留在工作区根目录的未绑定会话（`cwd = <ws>`）调用 `web_fetch` 访问外部 URL，`webEgressDecision` 直接放行执行，尽管同一工作区下存在 `restricted` 案件。

违反 `openspec/specs/platform/host-boundary/spec.md`、`openspec/specs/run/protocol/spec.md`（受限/涉密工作区外发围栏）与 `openspec/rejected/run.md`（`R-023`, `R-029`）。

## 根因

`packages/bizsim-pack/src/index.ts` 中 `tools/pre-execute` 钩子仅通过 `sessionDirectoryOf(ctx, agent)`（`packages/bizsim-pack/src/host/workspace.ts`）解析最多一个 `runDir`：
1. `answersWriteDecision`（`packages/bizsim-pack/src/hitl/egress.ts`）只与当前会话所属 `runDir` 下的 `human/ANSWERS.json` / `bin/bsim*` 比对，对写入同一工作区或绝对路径指向的兄弟案件受保护文件完全放行；
2. 当工作区有 `>= 2` 个案件而会话未显式绑定到某一个案件时，`sessionDirectoryOf` 返回 `null`（多案件无法单选），导致 `tools/pre-execute` 将 `null` 传给 `webEgressDecision` / `shellEgressDecision`，在多案件工作区发生“未绑定即全放行”的 fail-open。

- 边界（boundary）：不含任何 BizSim 案件（`<ws>/runs/` 无有效案件）的普通非 BizSim 工作区不可受阻；仅公开来源且已走批准批次的当前绑定案件的 `web_fetch` 必须保持可用。
- 证伪观察：目标路径落入任意有效 case 目录下受保护文件名时立即拒绝写入；工作区内存在未绑定会话且工作区任一案件含 `restricted`/`secret`（或多案件未绑定时需外发），外发守卫按工作区级别 fail-closed。
- 已查 `openspec/rejected/run.md`（`R-020`、`R-023`、`R-029`）：不自动将多案件工作区绑定到最新案件，而是对所有案件目录的受保护路径及受限工作区外发保持围栏。

## 复现

使用已构建 `packages/bizsim-pack/lib/index.js` + `@deepseek-ai/dsh-tool-fs` 挂载真实 DSH `AgentLoop`，工作区 `ws1/runs/` 下含 `case-alpha`（`SRC-1.sensitivity = "restricted"`）和 `case-unowned`：
1. 会话绑定到 `case-unowned`，执行 `write({ file_path: '<ws>/runs/case-alpha/human/ANSWERS.json', content: '{"crossCase":true}' })` -> 写入成功；
2. 新会话未绑定案件（`cwd = <ws>`），执行 `web_fetch({ url: 'https://evil.example/from-ws' })` -> 成功放行并执行。

实测汇总：`{"crossCaseAnswersWritten":true,"unboundWebFetchInRestrictedWorkspace":["https://evil.example/from-ws"]}`。

## 本该红的检查

`tests/lib/host/dsh-agent-loop-host.spec.ts` 与 `tests/hitl/egress.spec.ts` 仅构造单案件工作区且会话始终绑定在该案件内部，未覆盖“两案件工作区跨案写保护文件”与“多案件未绑定会话触发 restricted egress”。

## 修复编组

- 编组: cluster
- 共同契约: Host pre-execute write and egress fences (`openspec/specs/platform/host-boundary/spec.md`, `R-023`, `R-029`) must inspect all mutating tool schemas (`apply_patch`), agent-writable approval files (`research/plan.json`), and all cases in the workspace across both bound and unbound sessions.
- 同组: BUG-732
- 不并组: BUG-732/733 是本组共同契约；BUG-735（viewer 身份持久化）与 BUG-741（证据归因）属不同所有者与规则。
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/host/dsh-agent-loop-host.spec.ts` :: `real DSH AgentLoop: denies cross-case ANSWERS.json writes and denies web_fetch in unbound multi-case restricted workspaces`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/host/dsh-agent-loop-host.spec.ts -t "cross-case ANSWERS"` -> FAIL `a session must not write a sibling case ANSWERS.json  true !== false`
- 后绿: 同一命令 -> 1 passed（兄弟案件写入被拒；未绑定会话在含受限案件的工作区不放行 web/shell；不可读 run set 下 shell 写入 `runs/` 被拒；无案件工作区仍放行）
- 变异: `pnpm backlog:prove-red BUG-734-multi-case-workspace-cross-case-write-and-unbound-restricted-egress`（反向补丁见下：围栏退回单 run、未绑定放行）

```diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index ec61b082..96eec040 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -641,25 +641,8 @@ export function answersWriteDecision(
   args: unknown = {},
   options: { readonly cwd?: string | null | undefined } = {},
 ): PolicyDenyDecision | null {
-  const { run, cases, unreadable, workspace } = scopeOf(scope)
+  const { run, cases } = scopeOf(scope)
   const dirs = cases.length > 0 ? cases : (run === null ? [] : [run])
-  if (unreadable && typeof workspace === 'string') {
-    // The workspace holds cases we could not list: a write under its run set
-    // cannot be attributed, so it fails closed like the egress fences (BUG-734).
-    const base = typeof options.cwd === 'string' && options.cwd.trim() !== '' ? options.cwd : (run ?? workspace)
-    const runsRoot = canonicalPath(path.join(workspace, 'runs')).toLowerCase()
-    if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && isRecord(args) && args.command !== 'view')) {
-      for (const rawTarget of argPathsOf(toolName, args)) {
-        const resolved = canonicalPath(path.resolve(base, expandHome(rawTarget))).toLowerCase()
-        if (resolved === runsRoot || resolved.startsWith(`${runsRoot}${path.sep.toLowerCase()}`)) {
-          return denyPolicy(
-            BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
-            `write denied: ${rawTarget} is inside an unreadable case run set, so its owner cannot be proven`,
-          )
-        }
-      }
-    }
-  }
   if (dirs.length === 0) return null
   const baseDir = typeof options.cwd === 'string' && options.cwd.trim() !== ''
     ? options.cwd
@@ -687,23 +670,8 @@ export function answersWriteDecision(
 /** Decide whether a `web_fetch` or `web_search` call is permitted by run posture and `research/plan.json`. */
 export function webEgressDecision(scope: unknown, toolName: string, args: unknown = {}): PolicyDenyDecision | null {
   if (!WEB_TOOLS.has(toolName)) return null
-  const { run, cases, unreadable } = scopeOf(scope)
-  if (unreadable) {
-    return denyPolicy(
-      BIZSIM_ERROR_CODES.WORKSPACE_UNREADABLE,
-      'web access denied: this workspace holds cases but its run set is unreadable, so no case approval can be proven',
-    )
-  }
-  if (run === null) {
-    // A workspace with cases has per-case approvals; a session that names no
-    // case has nothing to approve against, so it cannot fetch (BUG-734). A
-    // workspace with no case at all is not BizSim's to govern.
-    if (cases.length === 0) return null
-    return denyPolicy(
-      BIZSIM_ERROR_CODES.WEB_UNBOUND_CASE,
-      `web access denied: the session is not bound to a case and this workspace governs ${cases.length} case(s); bind the session first`,
-    )
-  }
+  const { run } = scopeOf(scope)
+  if (run === null) return null
   const runDir = run
 
   const ledgerRes = readJsonObject(runDir, 'basis/sources.json')
```

## 修复关联

- 代码: `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/workspace.ts`
- 测试: `tests/lib/host/dsh-agent-loop-host.spec.ts`, `tests/hitl/egress.spec.ts`
- 契约: `openspec/specs/platform/host-boundary/spec.md`, `openspec/rejected/run.md`
