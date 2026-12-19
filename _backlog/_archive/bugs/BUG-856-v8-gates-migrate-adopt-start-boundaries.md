---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cli-deployment-trace-integrity
family: cli-deployment-trace-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-856-v8-gates-migrate-adopt-start-boundaries RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-856: `v8` 门禁列表不一致、`migrate` 洗白剥离 schema 的 `v99` 并清空 H0 问题、`adopt` 接收 `.archive`、`start` 未捕获 spawn `'error'`（限定项）

## 症状

兼容表与导航必须一致；迁移不得洗白未知未来版本或丢失原有问题；`adopt` 不得将 `.archive` 纳入活跃运行集；缺失二进制启动应优雅报错。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`v8Actual` 缺 `brief` 而 `v8Nav` 含 `brief`；`migrate` 以 exit 0 把 `v99` 转为通过 `pack`/`rec` 检查并抹除 `RUN.md` 问题；`adopt` 将 `.archive` 拷入 `<ws>/runs/.archive` 返回 exit 0；`start --dsh /nonexistent` 触发 Node 未捕获 `'error'` 事件崩溃。（限定：`acceptLaundered=false`，说明后续 `acceptPackForRun` 拦截了洗白后的包，未计为漏放。）

定位：[commands/migrate.ts](../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts) · [commands/adopt.ts](../../packages/bizsim-pack/scripts/bsim/commands/adopt.ts) · [commands/start.ts](../../packages/bizsim-pack/scripts/bsim/commands/start.ts#L117)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-48 [P1] v8Actual=["authorize","structure","assessment","scenario"] v8Nav=["authorize","structure","brief","assessment","scenario"] pack=false->true rec=false->true acceptLaundered=false mig=0 qWiped=true adoptDotArchive=0/true start=1:node:events:505 throw er; // Unhandled 'error' event`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: CLI input, profile-patch ownership, deployment isolation, trace projection, session summary, and migration/navigation boundaries fail closed without residue or host-path leakage.
- 同组: BUG-851-cli-value-flag-swallows-help, BUG-852-profile-patch-yaml-destruction-symlink, BUG-853-doctor-home-warning-setup-leftover, BUG-854-trace-summary-host-path-and-broken-table, BUG-855-session-summary-tool-latch-zstd-crash, BUG-856-v8-gates-migrate-adopt-start-boundaries
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: v8 navigation matches its phase gates; migration, adopt, and missing start nest fail closed
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-48 saw `v8Actual != v8Nav`, migrate status 0 with pack false->true and `qWiped=true`, adopted `.archive` true, and missing-dsh start with uncaught error. After the fix navigation matches v8 gates, v99 migration refuses, legacy question survives, hidden adopt is refused, and start reports `bsim: start failed`.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-856-v8-gates-migrate-adopt-start-boundaries` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index ddf74c48..63027eb0 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -99,7 +90,7 @@ function reviewedGateText(state: RunState, runDir: string): string {
   if (reviewRoute !== 'stop') {
     if (reviewRoute === 'finalize' || (candidateDisposition && canDispose)) {
       target = 'closed'
-      gates = phaseGates(state.run_type, 'closed', state.run_schema_version)
+      gates = phaseGates(state.run_type, 'closed')
     } else if (reviewRoute === 'candidates') {
       target = 'candidates'
       gates = ['review']
@@ -120,7 +111,7 @@ function expectedGateLine(state: RunState, runDir: string): string | null {
   else if (state.phase === 'candidates') target = 'validated'
   else if (state.phase === 'validated') target = 'closed'
   if (target === null) return null
-  const gates = phaseGates(state.run_type, target, state.run_schema_version)
+  const gates = phaseGates(state.run_type, target)
   const text = gates.length ? gates.map(name => `\`${name}\``).join(' + ') : 'none'
   return `${target}: ${text}`
 }
diff --git b/packages/bizsim-pack/src/lib/navigation.ts a/packages/bizsim-pack/src/lib/navigation.ts
index bd3b29f9..13dce8e9 100644
--- b/packages/bizsim-pack/src/lib/navigation.ts
+++ a/packages/bizsim-pack/src/lib/navigation.ts
@@ -178,13 +178,13 @@ export function nextGate(state: RunState): CompassGateTarget {
   if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] }
   if (state.phase === 'intake') return { target: 'framed', gates: ['frame'] }
   if (state.phase === 'framed') return { target: 'basis', gates: [] }
-  if (state.phase === 'basis') return { target: 'simulated', gates: phaseGates(state.run_type, 'simulated', state.run_schema_version) }
+  if (state.phase === 'basis') return { target: 'simulated', gates: phaseGates(state.run_type, 'simulated') }
   if (state.phase === 'simulated') {
-    return { target: 'reviewed', gates: phaseGates(state.run_type, 'reviewed', state.run_schema_version) }
+    return { target: 'reviewed', gates: phaseGates(state.run_type, 'reviewed') }
   }
-  if (state.phase === 'candidates') return { target: 'validated', gates: phaseGates(state.run_type, 'validated', state.run_schema_version) }
+  if (state.phase === 'candidates') return { target: 'validated', gates: phaseGates(state.run_type, 'validated') }
   if (state.phase === 'validated') {
-    return { target: 'closed', gates: phaseGates(state.run_type, 'closed', state.run_schema_version) }
+    return { target: 'closed', gates: phaseGates(state.run_type, 'closed') }
   }
   if (state.phase === 'reviewed') {
     // The caller renders the decision branch; without facts, no advance gate.
@@ -199,7 +199,7 @@ function reviewedGate(state: RunState, facts: CompassFacts = {}): CompassGateTar
   if (facts.reviewRoute === 'stop') return { target: null, gates: [] }
   const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0
   if (facts.reviewRoute === 'finalize' || (facts.candidateDisposition && canDispose)) {
-    return { target: 'closed', gates: phaseGates(state.run_type, 'closed', state.run_schema_version) }
+    return { target: 'closed', gates: phaseGates(state.run_type, 'closed') }
   }
   if (facts.reviewRoute === 'candidates') return { target: 'candidates', gates: ['review'] }
   return { target: null, gates: [] }
diff --git b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
index e753c784..8553b025 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
@@ -18,8 +18,6 @@ import { packIdentity } from '../../../src/lib/pack-id.ts'
 import { packRoot, templateDir } from '../../../src/lib/paths.ts'
 import { writeRunCli, writeRunMd, writeRunRecord } from '../../../src/lib/init.ts'
 import { scanFences } from '../../../src/lib/document.ts'
-import { sectionBody } from '../../../src/lib/md.ts'
-import { declaredRecordVersion } from '../../../src/lib/gates/record.ts'
 import { caseFiles } from '../../../src/lib/read.ts'
 import { nowIso, readState, writeCurrent, writeStateAtomic } from '../../../src/lib/state.ts'
 import { writeAtomic } from '../../../src/lib/write.ts'
@@ -30,19 +28,6 @@ function refuse(message: string): never {
   throw new Error(`cannot migrate case: ${message}`)
 }
 
-function sourceQuestion(runDir: string): string {
-  try {
-    const files = caseFiles(runDir)
-    if (files.exists('RUN.md')) {
-      const body = sectionBody(files.read('RUN.md'), 'Decision question')
-      if (body) return body.replace(/\s+/g, ' ').trim()
-    }
-  } catch {
-    // Fall back to the confirmation-aware reader for a malformed source.
-  }
-  return readQuestion(runDir)
-}
-
 /** Copy a case forward to a new directory and a new identity; never edit the source. */
 export const migrateCase = {
   usage: 'bsim migrate-case <oldRunDir> <newRunDir>',
@@ -71,9 +56,8 @@ export const migrateCase = {
       },
       ({ targetExists }) => {
         const state = readState(rawSource)
-        const declaredVersion = declaredRecordVersion(rawSource)
-        if (!isSupportedSchema(state.run_schema_version) || (declaredVersion !== null && !isSupportedSchema(declaredVersion))) {
-          refuse(`source schema v${String(state.run_schema_version ?? declaredVersion)} is outside this pack's supported range ${describeSchemaRange()}`)
+        if (!isSupportedSchema(state.run_schema_version)) {
+          refuse(`source schema v${String(state.run_schema_version)} is outside this pack's supported range ${describeSchemaRange()}`)
         }
         const current = packIdentity()
         const at = nowIso()
@@ -129,7 +113,7 @@ export const migrateCase = {
               }).join('\n')
               if (rewritten !== briefText) writeAtomic(staging, panelBrief, rewritten)
             }
-            writeRunMd(staging, next, sourceQuestion(rawSource))
+            writeRunMd(staging, next, readQuestion(rawSource))
             writeRunRecord(staging, next)
             writeCurrent(staging, next)
             appendCheckLog(
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
index 0f71c000..7fd4e17d 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
@@ -36,9 +36,6 @@ export const adopt = {
     const slug = optionalText(flags, 'slug', null)
     const finalSlug = slug === null ? null : assertCaseSlug(slug)
     const name = finalSlug === null ? path.basename(resolvedSource) : `case-${finalSlug}`
-    if (name.startsWith('.') || name.startsWith('_')) {
-      throw new Error(`cannot adopt hidden source directory name: ${name}`)
-    }
     const runs = runSetDir(workspace)
     const rawTarget = path.join(rawWorkspace, 'runs', name)
 
diff --git b/packages/bizsim-pack/scripts/bsim/commands/start.ts a/packages/bizsim-pack/scripts/bsim/commands/start.ts
index eba53794..ef4a5d5f 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/start.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/start.ts
@@ -129,11 +129,6 @@ export const start = {
       process.exitCode = signal ? 128 : (code ?? 0)
     })
     return new Promise((resolve) => {
-      child.on('error', (error) => {
-        process.stderr.write(`bsim: start failed: ${errorMessageOf(error)}\n`)
-        process.exitCode = 1
-        resolve(1)
-      })
       child.on('close', (code, signal) => { resolve(signal ? 128 : (code ?? 0)) })
     })
   },
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[commands/migrate.ts](../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts) · [commands/adopt.ts](../../packages/bizsim-pack/scripts/bsim/commands/adopt.ts) · [commands/start.ts](../../packages/bizsim-pack/scripts/bsim/commands/start.ts#L117)
- 永久回归落点：`tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: v8 navigation matches its phase gates; migration, adopt, and missing start nest fail closed
