---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-host-tool-guard-boundary
family: host-tool-guard-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-812-bash-workdir-ignored-by-guards RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-812: `tool-bash` 的 `workdir` 参数被 `answersWriteDecision` 与 `role-guard` 忽略

## 症状

Lead 写边界与受保护文件（`FINAL.md` / `VALIDATE.md` / `CHECKPOINT.md`）不可直接改写。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

校验器只检查 `command` 文本未结合 `workdir` 解析相对目标路径，导致在子目录 `workdir` 下执行相对写入直接放行并落盘。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-03 [P0] gFinal=undefined gVal=undefined dUnbound=null dUnreadable=null bashFinal=true bashCp=true`。
```

## 本该红的检查

- 现有 `tests/hitl/bash-differential.e2e.ts` 的 27 条攻击样本以及 `tests/hitl/egress.spec.ts` / `tests/hitl/write-fence-matrix.spec.ts` 未包含这个输入或参数形状；写围栏守卫没有对应红测，故漏掉。
- 修就绪时须先在建议泳道（`tests/hitl/bash-differential.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: One shell argument model resolves every write and egress question before execution: quotes, escapes, expansions and interpreters name the same targets the host guard enforces.
- 同组: BUG-810-shell-double-quote-escape-desync, BUG-811-shell-backslash-normalization-bypass, BUG-812-bash-workdir-ignored-by-guards, BUG-814-shell-expansion-archive-write-bypass, BUG-815-shell-cli-write-primitive-bypass, BUG-816-shell-egress-restricted-sibling-leak, BUG-818-shell-parser-three-way-divergence
- 不并组: BUG-813, BUG-817, BUG-819, BUG-820（另属 role、checkpoint 与 retry guard 契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: a tool-bash workdir is resolved when deciding protected writes
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前带 workdir=deliverables 的 bash FINAL 写入与带 workdir=pev/a/iter-1 的 VALIDATE 写入都返回 undefined，unbound scope 的 workdir 也返回 null；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-812-bash-workdir-ignored-by-guards` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index 1725ccd1..867d7f55 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -1241,28 +1193,25 @@ export function answersWriteDecision(
 ): PolicyDenyDecision | null {
   const { run, cases, unreadable, workspace } = scopeOf(scope)
   const dirs = cases.length > 0 ? cases : (run === null ? [] : [run])
-  const argRec = isRecord(args) ? args : null
-  const baseDir = typeof options.cwd === 'string' && options.cwd.trim() !== ''
-    ? options.cwd
-    : (run ?? workspace ?? dirs[0] ?? '')
-  const shellBaseDir = SHELL_TOOLS.has(toolName) && argRec && typeof argRec.workdir === 'string' && argRec.workdir.trim() !== ''
-    ? path.resolve(baseDir, expandHome(argRec.workdir))
-    : baseDir
   if (unreadable && typeof workspace === 'string') {
     // The workspace holds cases we could not list: a write under its run set
     // cannot be attributed, so it fails closed like the egress fences (BUG-734).
+    const base = typeof options.cwd === 'string' && options.cwd.trim() !== '' ? options.cwd : (run ?? workspace)
     const runsRoot = canonicalPath(path.join(workspace, 'runs')).toLowerCase()
     if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && isRecord(args) && args.command !== 'view')) {
-      const deny = unreadableRunsDecision(argPathsOf(toolName, args), baseDir, runsRoot)
+      const deny = unreadableRunsDecision(argPathsOf(toolName, args), base, runsRoot)
       if (deny) return deny
     }
     if (SHELL_TOOLS.has(toolName)) {
-      const targets = shellWriteTargets(normalizeShellCommand(argCommandOf(args)), shellBaseDir)
-      const deny = unreadableRunsDecision(targets, shellBaseDir, runsRoot)
+      const deny = unreadableRunsDecision(shellWriteTargets(normalizeShellCommand(argCommandOf(args)), base), base, runsRoot)
       if (deny) return deny
     }
   }
   if (dirs.length === 0) return null
+  const baseDir = typeof options.cwd === 'string' && options.cwd.trim() !== ''
+    ? options.cwd
+    : (run ?? dirs[0] ?? '')
+  const argRec = isRecord(args) ? args : null
   if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && argRec?.command !== 'view')) {
     for (const rawTarget of argPathsOf(toolName, args)) {
       const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(rawTarget))).toLowerCase()
@@ -1276,7 +1225,7 @@ export function answersWriteDecision(
     }
   }
   if (SHELL_TOOLS.has(toolName)) {
-    const mutation = shellMutationOf(normalizeShellCommand(argCommandOf(args)), shellBaseDir, dirs)
+    const mutation = shellMutationOf(normalizeShellCommand(argCommandOf(args)), baseDir, dirs)
     if (mutation) return denyPolicy(mutation.code, mutation.reason)
   }
   return null
diff --git a/packages/bizsim-pack/src/hitl/role-guard.ts b/packages/bizsim-pack/src/hitl/role-guard.ts
index 3deeabc7..a49dc04b 100644
--- a/packages/bizsim-pack/src/hitl/role-guard.ts
+++ b/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -428,10 +416,7 @@ function evaluateLeadBoundary(
   const write = isWriteInvocation(toolName, toolArgs)
   const shell = SHELL_TOOLS.has(toolName)
   if (!write && !shell) return undefined
-  const shellCwd = isRecord(toolArgs) && typeof toolArgs.workdir === 'string' && toolArgs.workdir.trim() !== ''
-    ? path.resolve(info.cwd, expandHome(toolArgs.workdir))
-    : info.cwd
-  const rawTargets = write ? argPathsOf(toolName, toolArgs) : shellWriteTargets(argCommandOf(toolArgs), shellCwd)
+  const rawTargets = write ? argPathsOf(toolName, toolArgs) : shellWriteTargets(argCommandOf(toolArgs), info.cwd)
   for (const hit of caseTargetHits(rawTargets, info.cwd, info.cases)) {
     if (PEV_VALIDATE_RE.test(hit.rel) || PANEL_VERDICT_FILE_RE.test(hit.rel)) {
       return makeDeny(
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts)
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: a tool-bash workdir is resolved when deciding protected writes
