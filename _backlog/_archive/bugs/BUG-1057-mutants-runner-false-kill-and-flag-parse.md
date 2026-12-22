---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-runner-integrity
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1057-mutants-runner-false-kill-and-flag-parse -> RED (Expected values to be strictly equal) / GREEN (tests/checks/quality/mutants.test.ts :: selectMutants supports --flag=value and rejects unknown flags instead of running all); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1057: mutants runner collapses spawn/crash errors to KILLED and silently ignores --flag=value or unknown flags

## 症状

In `checks/mutants/run.ts`:
1. Passing `--only=M1`, `--files=<path>`, or a typo flag `--record-baselin` produces `mode: 'all'`, `selected.length: 80`, `errors: []` — silently running the full mutant suite (or skipping baseline recording) instead of filtering or rejecting unknown flags.
2. In `spawnPassFail()` + `runPoolWorkers()`, child processes run with `stdio: 'ignore'` and `child.on('error', () => finish(false))`, which maps directly to `passed ? 'SURVIVED' : 'KILLED'`. Any missing Vitest binary, spawn failure, config crash, or TS transform/syntax error is silently reported as `KILLED`.

## 根因

- `flagValueOf()` looks up exact tokens with `argv.indexOf(flag)` and never parses `--flag=value` or rejects unrecognized CLI flags.
- `spawnPassFail()` returns a bare `boolean` (`code === 0`) without preserving spawn errors, signals, or exit distinction between test-assertion failure and runner/config failure. `runPoolWorkers()` treats every `false` as `KILLED`.

Boundary: valid space-separated flags (`--only M1`, `--files a,b`, `--changed-since ref`, `--record-baseline`, `--list`) and real Vitest assertion failures must continue working identically.

## 复现

Call `selectMutants` from `checks/mutants/run.ts`:
- `selectMutants(['--only=M1'])`
- `selectMutants(['--record-baselin'])`
- `selectMutants(['--files=packages/bizsim-pack/src/lib/document.ts'])`

Observed output:
```json
--only=M1 => {"mode":"all","count":80,"errors":[]}
--record-baselin => {"mode":"all","count":80,"errors":[]}
--files=doc.ts => {"mode":"all","count":80,"errors":[]}
```

Expected output: `--only=M1` and `--files=...` select the requested subset (or explicitly reject `=` syntax); `--record-baselin` fails with an unknown-flag error (`exit 2`). Spawn/config/crash failures in `spawnPassFail` report `INVALID`/runner error rather than `KILLED`.

## 本该红的检查

检查面：变异测试 runner 完整性（参数校验与失败归因）。`mutants` 测试仅传空格分隔的合法 flag 且未注入坏 Vitest 可执行文件或配置崩溃。

## 修复编组

- 编组: cluster
- 共同契约: 验证 runner/router 必须保真读取 git/子进程状态并把非测试失败与漏跑显式判红，不得截断路径、吞错伪造通过或遗留孤儿进程。
- 同组: BUG-1050, BUG-1057, BUG-1060
- 不并组: BUG-1049, BUG-1051..1056, BUG-1058, BUG-1059; BUG-1061

## 修好判据

- 永久回归: tests/checks/quality/mutants.test.ts :: selectMutants supports --flag=value and rejects unknown flags instead of running all
- 必须保持：`--changed-since` 无重命名检测（BUG-925）与既有 `baseline.json` 校验不变。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/quality/mutants.test.ts :: selectMutants supports --flag=value and rejects unknown flags instead of running all` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1057-mutants-runner-false-kill-and-flag-parse`（反向补丁见下）。

```diff
diff --git b/checks/mutants/run.ts a/checks/mutants/run.ts
index 6cd0b38f..c6917a71 100644
--- b/checks/mutants/run.ts
+++ a/checks/mutants/run.ts
@@ -932,8 +932,6 @@ function cleanupWorktreePool(root: string, poolDir: string, workerDirs: readonly
   git(['worktree', 'prune'], root)
 }
 
-type SpawnOutcome = 'passed' | 'failed' | 'error'
-
 function spawnPassFail(
   command: string,
   args: readonly string[],
@@ -941,31 +939,19 @@ function spawnPassFail(
   env: NodeJS.ProcessEnv,
   shell: boolean,
   activeChildren: Set<ChildProcess>,
-): Promise<SpawnOutcome> {
+): Promise<boolean> {
   return new Promise((resolve) => {
-    const child = spawn(command, [...args], { cwd, env, shell, stdio: ['ignore', 'ignore', 'pipe'] })
+    const child = spawn(command, [...args], { cwd, env, shell, stdio: 'ignore' })
     activeChildren.add(child)
-    let stderr = ''
-    child.stderr?.on('data', (chunk: Buffer) => {
-      if (stderr.length < 4096) stderr += chunk.toString('utf8')
-    })
     let settled = false
-    const finish = (outcome: SpawnOutcome): void => {
+    const finish = (passed: boolean): void => {
       if (settled) return
       settled = true
       activeChildren.delete(child)
-      resolve(outcome)
+      resolve(passed)
     }
-    child.on('error', () => { finish('error') })
-    child.on('close', (code, signal) => {
-      if (signal !== null || code === null) { finish('error'); return }
-      if (code === 0) { finish('passed'); return }
-      if (code >= 2 && /ENOENT|SyntaxError|Cannot find module|Failed to load/i.test(stderr)) {
-        finish('error')
-        return
-      }
-      finish('failed')
-    })
+    child.on('error', () => { finish(false) })
+    child.on('close', (code) => { finish(code === 0) })
   })
 }
 
@@ -983,7 +969,7 @@ function runSuiteInWorktree(
   suite: string,
   project: VitestProject | null,
   activeChildren: Set<ChildProcess>,
-): Promise<SpawnOutcome> {
+): Promise<boolean> {
   if (project !== null) {
     const childEnv: NodeJS.ProcessEnv = { ...process.env }
     delete childEnv.BSIM_REPO_ROOT
@@ -1026,10 +1012,11 @@ export function suiteConfigErrors(mutants: readonly MutantSpec[], root: string =
 }
 
 export function onlySelectionErrors(argv: readonly string[], mutants: readonly MutantSpec[] = MUTANTS): string[] {
-  const only = flagValueOf(argv, '--only')
-  if (!only.present) return []
-  if (!only.value) return ['--only needs a mutant id']
-  if (!mutants.some(mutant => mutant.id === only.value)) return [`unknown mutant id: ${only.value}`]
+  const index = argv.indexOf('--only')
+  if (index < 0) return []
+  const value = argv[index + 1]
+  if (!value || value.startsWith('--')) return ['--only needs a mutant id']
+  if (!mutants.some(mutant => mutant.id === value)) return [`unknown mutant id: ${value}`]
   return []
 }
 
@@ -1067,46 +1054,11 @@ function defaultChangedFilesSince(ref: string, root: string): ChangedFilesResult
   return { ok: true, files }
 }
 
-const KNOWN_MUTANT_FLAGS = new Set([
-  '--list',
-  '--record-baseline',
-  '--only',
-  '--files',
-  '--changed-since',
-  '--workers',
-  '--json',
-])
-
 function flagValueOf(argv: readonly string[], flag: string): { present: boolean; value: string | null } {
-  for (let i = 0; i < argv.length; i += 1) {
-    const token = argv[i] ?? ''
-    if (token === flag) {
-      const value = argv[i + 1]
-      return { present: true, value: value && !value.startsWith('--') ? value : null }
-    }
-    if (token.startsWith(`${flag}=`)) {
-      const value = token.slice(flag.length + 1)
-      return { present: true, value: value.length > 0 ? value : null }
-    }
-  }
-  return { present: false, value: null }
-}
-
-function unknownMutantFlags(argv: readonly string[]): string[] {
-  const unknown: string[] = []
-  const valueFlags = new Set(['--only', '--files', '--changed-since', '--workers'])
-  for (let i = 0; i < argv.length; i += 1) {
-    const token = argv[i] ?? ''
-    if (!token.startsWith('--')) continue
-    const eq = token.indexOf('=')
-    const name = eq >= 0 ? token.slice(0, eq) : token
-    if (!KNOWN_MUTANT_FLAGS.has(name)) {
-      unknown.push(token)
-    } else if (eq < 0 && valueFlags.has(name)) {
-      i += 1
-    }
-  }
-  return unknown
+  const index = argv.indexOf(flag)
+  if (index < 0) return { present: false, value: null }
+  const value = argv[index + 1]
+  return { present: true, value: value && !value.startsWith('--') ? value : null }
 }
 
 /** Resolve active mutant subset from `--only`, `--files`, or `--changed-since` CLI flags. */
@@ -1115,15 +1067,6 @@ export function selectMutants(
   mutants: readonly MutantSpec[] = MUTANTS,
   options: MutantSelectionOptions = {},
 ): MutantSelectionResult {
-  const unknown = unknownMutantFlags(argv)
-  if (unknown.length > 0) {
-    return {
-      mode: 'all',
-      selected: [],
-      errors: [`unknown flag(s): ${unknown.join(', ')}`],
-      emptyNotice: null,
-    }
-  }
   const record = argv.includes('--record-baseline')
   const only = flagValueOf(argv, '--only')
   const filesFlag = flagValueOf(argv, '--files')
@@ -1218,17 +1161,13 @@ async function runPoolWorkers(
         continue
       }
       fs.writeFileSync(file, applied.next, 'utf8')
-      let outcome: SpawnOutcome = 'error'
+      let passed = false
       try {
-        outcome = await runSuiteInWorktree(workerDir, mutant.suite, projectBySuite.get(mutant.suite) ?? null, activeChildren)
+        passed = await runSuiteInWorktree(workerDir, mutant.suite, projectBySuite.get(mutant.suite) ?? null, activeChildren)
       } finally {
         fs.writeFileSync(file, original, 'utf8')
       }
-      results[index] = {
-        ...mutant,
-        result: outcome === 'passed' ? 'SURVIVED' : outcome === 'failed' ? 'KILLED' : 'INVALID',
-        detail: mutant.suite,
-      }
+      results[index] = { ...mutant, result: passed ? 'SURVIVED' : 'KILLED', detail: mutant.suite }
     }
   }
   await Promise.all(workerDirs.map(workerDir => runOneWorker(workerDir)))
```

## 修复关联

- `checks/mutants/run.ts`
- `checks/mutants/lock.ts`
