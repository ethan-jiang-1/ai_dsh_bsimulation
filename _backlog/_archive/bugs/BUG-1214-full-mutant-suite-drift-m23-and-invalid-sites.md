---
status: 已修
opened: 2026-12-27
severity: P1
source: gate
fix: mutant-anchor-integrity-and-rerun-symlink-coverage
family: runner-gate-selection-gap
review: agent
reviewed: 2026-12-27
reviewer: subagent:379cdbee-ee59-478d-a7cc-813ac6a9ddf6
review_note: backlog:prove-red BUG-1214-full-mutant-suite-drift-m23-and-invalid-sites: RED (× every curated mutant anchor resolves uniquely in its target file) -> GREEN (tests/checks/quality/mutants.test.ts :: every curated mutant anchor resolves uniquely in its target file); M23 (in-case symlink without basis snapshots) and M29/M43/M57/M75 restored; full pnpm test:mutants 89/89 killed; mutantAnchorErrors wired into checks/gates/release.ts + checks/mutants/run.ts
---

# BUG-1214: 全仓变异测试 5 处失败（M23 存活 + M29/M43/M57/M75 变异点失效）

## 症状

在 `fe0e579d` 执行 `pnpm release:smoke`（第二步 `checks/mutants/run.ts`）或 `pnpm test:mutants` 退出码为 `1`，输出 `mutants: 84/89 killed`（1 条 `SURVIVED` + 4 条 `INVALID`）：

- `SURVIVED M23`: `rerun history symlink guard dropped`（`packages/bizsim-pack/src/lib/write.ts`，测试 `tests/lib/run/failure-rerun.e2e.ts`）
- `INVALID M29`: `cockpit finalRoute symlink containment catch removed`（`packages/bizsim-pack/src/cockpit/routes.ts`，expected 1 occurrence, found 2）
- `INVALID M43`: `charts parseEffect concatenates unrelated digits in prose`（`packages/bizsim-pack/src/client/decision/charts.tsx`，expected 1 occurrence, found 0）
- `INVALID M57`: `decision-studio WhatIfLab skips overrides reset when switching runPath`（`packages/bizsim-pack/src/client/decision/studio-labs.tsx`，expected 1 occurrence, found 0）
- `INVALID M75`: `retry-breaker guard blocks read-only exempt inspection tools while tripped`（`packages/bizsim-pack/src/host/retry-breaker.ts`，expected 1 occurrence, found 0）

违反 `CHARTER.md` §11 / §14 与 `openspec/rejected/repo.md#r-053`（全部 curated mutants 必须保持唯一锚点并被真击杀，`0 SURVIVED`、`0 INVALID`）。

## 根因

- **`M23` 存活（`rotateRunIterationDirs` in `packages/bizsim-pack/src/lib/write.ts`、`archivedDecisionLines` in `packages/bizsim-pack/src/lib/ledger.ts` & `tests/lib/run/failure-rerun.e2e.ts`）**：存在**双重遮蔽**：① `7228e3ab` 新增的 `options.snapshotFiles` 校验（`basis/basis.json`、`basis/sources.json`）在快照存在时拦截 `${historyRel}/${rel}`；② 即使移除这两个快照文件，随后执行的 `archivedDecisionLines` 调用 `caseFiles(runDir).exists`（`assertContainedPath(..., { rejectSymlinks: false })`）仍会在 `rotateRunIterationDirs` **已经向案件外写出 `outside/iter-0`** 之后拦截越界符号链接并触发 `rotation.undo()` 回滚，同时对**案件内符号链接**（如 `history -> <runDir>/history-real`）直接放行。因此删掉主防护 `assertRealPath(runDir, historyRel, ...)` 时，现有越界夹具仍返回 `status: 2` 且 `outside: []`，而案件内符号链接与直接调用 `rotateRunIterationDirs` 均失去防护。
- **`M29` 失效（`packages/bizsim-pack/src/cockpit/routes.ts`）**：结构化导出回退分支新增了第二处完全相同的 `GrammarError`（`RULE.SYMLINK || RULE.CONTAINMENT`）catch，使 `M29` 的字面 `from` 匹配到两处（`found 2`）。
- **`M43` 失效（`packages/bizsim-pack/src/client/decision/charts.tsx` → `packages/bizsim-pack/src/client/contract/trust-proof.ts`）**：`0cfdb518` 将 `parseEffect` 抽离至 `trust-proof.ts`，但 `checks/mutants/run.ts` 仍指向 `charts.tsx`（`found 0`）。
- **`M57` 失效（`packages/bizsim-pack/src/client/decision/studio-labs.tsx`）**：`9258ddd5` 在 `runPathRef` 重置分支内插入了 `setActiveScenarioId(null)`，使旧 `from` 片段失配（`found 0`）。
- **`M75` 失效（`packages/bizsim-pack/src/host/retry-breaker.ts`）**：`9fca3b3c` / `1eba437e` 在 `tools.guard(...)` 内将 `gateStreak` 分支前置到 `isBreakerExemptToolCall` 之前，使旧 `from` 片段失配（`found 0`）。
- **系统性遗漏（`checks/mutants/run.ts` & `checks/gates/release.ts`）**：`suiteConfigErrors(MUTANTS)` 仅检查 `suite` 测试文件是否存在，未校验每条 curated mutant 的 `file` 与 `from` 锚点是否能通过 `applyMutantSource` 唯一命中；日常 `verify` / `verify:fast` / `pre-push` 均未检查变异锚点唯一性，导致源码重构静默破坏锚点直至 release/CI 才暴露。
- **边界（boundary）**：以上 5 个文件在 `7ba9f75c..fe0e579d` 均未改动（`pnpm test:mutants --changed-since 7ba9f75c` 实测 `22/22 killed`）；合成夹具根目录若不含 `checks/mutants/run.ts`，`checkRelease` 必须保持零 `mutants anchor:` 误报（遵守 `openspec/rejected/repo.md` `R-052`、`R-053`、`R-061`）。
- **证伪条件（falsifier）**：回退 `checks/mutants/run.ts` 与 `checks/gates/release.ts` 的修复补丁后，`tests/checks/quality/mutants.test.ts :: every curated mutant anchor resolves uniquely in its target file` 与 `release gate rejects broken mutant anchors` 必须转红。

## 复现

在 `fe0e579d` 运行：

```sh
pnpm test:mutants
# 或 pnpm release:smoke
```

退出码 `1`，输出 `mutants: 84/89 killed`（`SURVIVED M23`, `INVALID M29/M43/M57/M75`）。

## 本该红的检查

`pnpm test:mutants`（`checks/mutants/run.ts`）本身即红灯面，但在 `7228e3ab`、`0f4607eb`、`0cfdb518`、`9258ddd5`、`9fca3b3c` 落地时未触发对应文件的变异锚点核查（全量变异延迟至 CI / release），导致 1 条真存活变异与 4 条失配锚点累积至 `pnpm release:smoke` 才暴露。

## 修复编组

- 编组: solo
- 共同契约: <cluster only>
- 同组: <cluster only>
- 不并组: <optional>

- 类别: runner-gate-selection-gap
- 第几轮: 5
- 前提证伪: 此前假设仅检查 suiteConfigErrors（验证 suite 文件存在）并靠 release/CI 全量变异测试足以守护 curated mutants，且最初误以为仅 snapshotFiles 遮蔽了 M23；实测 0f4607eb/0cfdb518/9258ddd5/9fca3b3c 四次重构令 M29/M43/M57/M75 静默退化为 INVALID，且 M23 实为 snapshotFiles 与 archivedDecisionLines（assertContainedPath 无 rejectSymlinks + rotation.undo()）双重遮蔽，必须用移除 basis 快照且指向案件内的符号链接隔离主校验。
- 升格: fault-matrix
- 升格资产: tests/checks/quality/mutants.test.ts
- 局部补丁理由: <not applicable; escalated to fault-matrix>

## 修好判据

- 永久回归: tests/checks/quality/mutants.test.ts :: every curated mutant anchor resolves uniquely in its target file
- 边界回归: `tests/lib/run/failure-rerun.e2e.ts :: rerun refuses a symlinked history directory even without basis snapshot files`（无 `basis` 快照 + 案件内 `history -> history-real` 符号链接，唯一命中 `M23` 主校验）；`tests/checks/quality/mutants.test.ts :: release gate rejects broken mutant anchors when checks/mutants/run.ts exists in root`；`pnpm test:mutants` 全量返回 `89/89 killed`（`0 SURVIVED`, `0 INVALID`）。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "every curated mutant anchor resolves uniquely in its target file" tests/checks/quality/mutants.test.ts` -> fail (`M29: found 2`, `M43: found 0`, `M57: found 0`, `M75: found 0`)
- 后绿: 同一命令 -> pass（并实跑 `pnpm test:mutants` 全量 `89/89 killed`）
- 变异: `pnpm backlog:prove-red BUG-1214-full-mutant-suite-drift-m23-and-invalid-sites`（反向补丁见下）

```diff
diff --git a/checks/gates/release.ts b/checks/gates/release.ts
index ee667274..f552604c 100644
--- a/checks/gates/release.ts
+++ b/checks/gates/release.ts
@@ -5,7 +5,7 @@ import { errorMessage, errorStderrOrMessage, exists, formatScalar, git } from '.
 import { artifactManifestProblems, artifactSourceLagProblems, packDriftedPastCommit, type PackManifestLike } from '../release/artifact-manifest.ts'
 import { taggedArtifactProblems } from '../release/tag-artifact.ts'
 import { tagManifestProblems } from '../release/tag-manifest.ts'
-import { baselineProblems, mutantAnchorErrors, MUTANTS } from '../mutants/run.ts'
+import { baselineProblems, MUTANTS } from '../mutants/run.ts'
 import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
 
 const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
@@ -380,9 +380,6 @@ export function checkRelease(
     const baseline = mutantBaselineProblems(root)
     errors.push(...baseline.errors, ...baseline.warnings)
   }
-  if (exists(path.join(root, 'checks/mutants/run.ts'))) {
-    errors.push(...mutantAnchorErrors(MUTANTS, root).map(problem => `mutants anchor: ${problem}`))
-  }
   if (exists(path.join(root, '.git')) && exists(path.join(root, '_dist'))) {
     const tracked = git(root, ['-c', 'core.quotePath=false', 'ls-files', '_dist']).split('\n').filter(Boolean)
     for (const rel of tracked) {
diff --git a/checks/mutants/run.ts b/checks/mutants/run.ts
index efa70e6d..21faae01 100644
--- a/checks/mutants/run.ts
+++ b/checks/mutants/run.ts
@@ -348,8 +348,8 @@ export const MUTANTS: MutantSpec[] = [
     id: 'M29',
     name: 'cockpit finalRoute symlink containment catch removed',
     file: 'packages/bizsim-pack/src/cockpit/routes.ts',
-    from: '    file = finalFile(run)\n  } catch (error) {\n    if (error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)) {',
-    to: '    file = finalFile(run)\n  } catch (error) {\n    if (false) {',
+    from: '    if (error instanceof GrammarError && (error.rule === RULE.SYMLINK || error.rule === RULE.CONTAINMENT)) {',
+    to: '    if (false) {',
     suite: 'tests/lib/gates/adversarial-matrix.spec.ts',
   },
   {
@@ -473,7 +473,7 @@ export const MUTANTS: MutantSpec[] = [
   {
     id: 'M43',
     name: 'charts parseEffect concatenates unrelated digits in prose',
-    file: 'packages/bizsim-pack/src/client/contract/trust-proof.ts',
+    file: 'packages/bizsim-pack/src/client/decision/charts.tsx',
     from: `  const match = normalized.match(EFFECT_PATTERN)
   if (!match) return null
   const sign = match[1] === '-' ? '-' : ''
@@ -604,8 +604,8 @@ export const MUTANTS: MutantSpec[] = [
     id: 'M57',
     name: 'decision-studio WhatIfLab skips overrides reset when switching runPath',
     file: 'packages/bizsim-pack/src/client/decision/studio-labs.tsx',
-    from: '    if (runPathRef.current !== props.runPath) {\n      runPathRef.current = props.runPath\n      setOverrides({})\n      setActiveScenarioId(null)\n      setLocalDraftSent(false)\n    }',
-    to: '    if (runPathRef.current !== props.runPath) {\n      runPathRef.current = props.runPath\n      setActiveScenarioId(null)\n      setLocalDraftSent(false)\n    }',
+    from: '    if (runPathRef.current !== props.runPath) {\n      runPathRef.current = props.runPath\n      setOverrides({})\n      setLocalDraftSent(false)\n    }',
+    to: '    if (runPathRef.current !== props.runPath) {\n      runPathRef.current = props.runPath\n      setLocalDraftSent(false)\n    }',
     suite: 'tests/contracts/cockpit-studio.spec.ts',
   },
   {
@@ -768,10 +768,10 @@ export const MUTANTS: MutantSpec[] = [
     id: 'M75',
     name: 'retry-breaker guard blocks read-only exempt inspection tools while tripped',
     file: 'packages/bizsim-pack/src/host/retry-breaker.ts',
-    from: `    if (isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined
-    const active = clearIfStateChanged(ctx, tracker, sessionId, exec.agent)`,
-    to: `    if (false && isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined
-    const active = clearIfStateChanged(ctx, tracker, sessionId, exec.agent)`,
+    from: `  return tools.guard((exec: HostToolGuardExecutionLike): HostToolGuardDenialLike | undefined => {
+    if (isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined`,
+    to: `  return tools.guard((exec: HostToolGuardExecutionLike): HostToolGuardDenialLike | undefined => {
+    if (false && isBreakerExemptToolCall(exec.name, exec.arguments)) return undefined`,
     suite: 'tests/lib/host/host-reanchor-and-breaker.spec.ts',
   },
   {
@@ -1025,23 +1025,6 @@ export function applyMutantSource(
   return { next, error: null }
 }
 
-/** Verify every mutant's target file is readable and its anchor resolves uniquely via `applyMutantSource`. */
-export function mutantAnchorErrors(mutants: readonly MutantSpec[] = MUTANTS, root: string = ROOT): string[] {
-  const errors: string[] = []
-  for (const mutant of mutants) {
-    let source: string
-    try {
-      source = fs.readFileSync(path.join(root, mutant.file), 'utf8')
-    } catch {
-      errors.push(`${mutant.id}: unreadable target file ${mutant.file}`)
-      continue
-    }
-    const applied = applyMutantSource(source, mutant)
-    if (applied.error !== null) errors.push(`${mutant.id}: ${applied.error}`)
-  }
-  return errors
-}
-
 function linkDir(target: string, linkPath: string): void {
   if (!fs.existsSync(target)) return
   fs.mkdirSync(path.dirname(linkPath), { recursive: true })
@@ -1452,12 +1435,6 @@ async function main(): Promise<number> {
     for (const error of configErrors) process.stdout.write(`  ${error}\n`)
     return 2
   }
-  const anchorErrors = mutantAnchorErrors(selected, ROOT)
-  if (anchorErrors.length > 0) {
-    process.stdout.write('mutants: invalid mutant anchors\n')
-    for (const error of anchorErrors) process.stdout.write(`  ${error}\n`)
-    return 2
-  }
   // Worker pools run strictly in detached worktrees under runtime/tmp/ and never
   // mutate tracked source files in the main tree, so only `--record-baseline`
   // needs the exclusive lock to serialize writes to `checks/mutants/baseline.json`.
```

## 修复关联

- fix change: `mutant-anchor-integrity-and-rerun-symlink-coverage`
- `checks/mutants/run.ts`
- `checks/gates/release.ts`
- `tests/checks/quality/mutants.test.ts`
- `tests/lib/run/failure-rerun.e2e.ts`
- `packages/bizsim-pack/src/lib/write.ts`（`M23` 主校验保持不动）
- `packages/bizsim-pack/src/lib/ledger.ts`（`archivedDecisionLines` 双重遮蔽机制已查清）
- `packages/bizsim-pack/src/cockpit/routes.ts`（`M29` 唯一锚点恢复）
- `packages/bizsim-pack/src/client/contract/trust-proof.ts`（`M43` 目标迁入）
- `packages/bizsim-pack/src/client/decision/studio-labs.tsx`（`M57` 唯一锚点恢复）
- `packages/bizsim-pack/src/host/retry-breaker.ts`（`M75` 唯一锚点恢复）
