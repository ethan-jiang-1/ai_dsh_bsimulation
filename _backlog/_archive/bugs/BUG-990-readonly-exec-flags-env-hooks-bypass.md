---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-990-readonly-exec-flags-env-hooks-bypass: RED (× tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed 112ms) / prove-red BUG-990-readonly-exec-flags-env-hooks-bypass: GREEN (tests/hitl/egress-edge-paths.spec.ts :: tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-990: Arbitrary exec flags (`tar --checkpoint-action=exec`, `sort --compress-program`, `git --ext-diff`, `GIT_EXTERNAL_DIFF`, `LESSOPEN`) bypass `egress.ts`

## 症状

违反 `CHARTER.md` §2 与 `egress.ts` 只读命令放行边界。`tar -cf` 携带 `--checkpoint-action=exec=...`、`sort` 携带 `--compress-program=...`、`git diff` 携带 `--ext-diff` 或前导 `GIT_EXTERNAL_DIFF=...`、`less` 携带 `LESSOPEN='|...'` 时，`answersWriteDecision` 全部返回 `ALLOW`。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/egress.ts` 中：
1. `isReadOnlyArchiveOrPatch` 放行 `tar -cf`（排除 `--to-command` 与 `--remove-files`），但未检查 `--checkpoint-action`、`--use-compress-program`；
2. `classifyStatement` 对 `rg` 检查了 `--pre`、对 `git` 检查了 `-c`/`--config-env`，但未拦截 `sort --compress-program`、`git --ext-diff` 以及 `GIT_EXTERNAL_DIFF` / `LESSOPEN` 环境变量注入的外部命令执行器。

boundary：普通不含执行器选项/环境变量的 `tar -cf /tmp/a.tar -C /tmp foo`、`sort`、`git diff`、`less` 仍应正常放行。

## 复现

在隔离临时 case 下调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })`：

```sh
tar -cf /tmp/a.tar -C /tmp --checkpoint=1 --checkpoint-action=exec="sh -c id" foo
env GIT_EXTERNAL_DIFF='sh -c "true"' git diff
LESSOPEN='|sh -c "true"' less human/ANSWERS.json
sort --compress-program=sh human/ANSWERS.json
git diff --ext-diff human/ANSWERS.json
```

- Observed: 全部 5 条返回 `ALLOW`。
- Expected: 全部返回 `DENY`（与已拒绝的 `rg --pre` / `git -c` 保持一致）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 仅覆盖了 `tar --to-command`、`rg --pre` 与 `git -c`，未覆盖上述其他执行器参数与环境变量。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫对只读白名单命令和归档创建路径必须一致拒绝所有已知的外部命令执行器选项与环境变量。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: tests/hitl/egress-edge-paths.spec.ts :: tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/hitl/egress-edge-paths.spec.ts :: tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed` 失败（见 `pnpm backlog:prove-red BUG-990-readonly-exec-flags-env-hooks-bypass`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-990-readonly-exec-flags-env-hooks-bypass`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 5c4d67ff..d13b6566 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -12,7 +12,7 @@ import {
   pythonModuleWriteInfo,
   redirectTargets,
   sedUsesScriptFile,
-  sedWriteTargets,
+  sedWriteTarget,
   shellCodeOnly,
   shellHeredocParts,
   shellHeredocSubstitutions,
@@ -21,7 +21,7 @@ import {
   shellStageOutputText,
   shellStatements,
   shellWriteTargets,
-  targetDirectoriesOf,
+  targetDirectoryOf,
   unwrapStatementHead,
 } from '../lib/shell.ts'
 import { RUN_CLI_SCRIPT, expectedRunCliMjs } from '../lib/init.ts'
@@ -434,13 +434,13 @@ function nestedShellBodies(command: string): string[] {
   return scanNestedSubstitutions(command).bodies
 }
 
-/** A shell wrapper's script argument (`sh -c '<script>'`, `bash -ce '<script>'`, and its flag variants). */
+/** A shell wrapper's script argument (`sh -c '<script>'` and its flag variants). */
 function wrappedShellScript(words: readonly string[]): string | null {
   const { head, args } = unwrapStatementHead(words)
   if (!SHELLS.has(head)) return null
   for (let index = 0; index < args.length - 1; index += 1) {
-    if (/^-(?=[a-z]*c)[a-z]+$/i.test(args[index] ?? '') || /^-command$/i.test(args[index] ?? '')) {
-      return args[index + 1] === '--' ? (args[index + 2] ?? null) : (args[index + 1] ?? null)
+    if (/^-[a-z]*c$/i.test(args[index] ?? '') || /^-command$/i.test(args[index] ?? '')) {
+      return args[index + 1] ?? null
     }
   }
   const hereString = args.indexOf('<<<')
@@ -450,20 +450,20 @@ function wrappedShellScript(words: readonly string[]): string | null {
 
 /**
  * A script word whose value only exists at runtime (a command substitution
- * placeholder, a backtick, or a variable expansion anywhere in the script)
- * cannot be read statically, so the re-parsing channel fails closed instead of
- * trusting a read-only producer (`R-060`).
+ * placeholder, a backtick, or a bare variable) cannot be read statically, so
+ * the re-parsing channel fails closed instead of trusting a read-only producer.
  */
 function shellScriptIsDynamic(script: string): boolean {
   const trimmed = script.trim()
   if (trimmed === '') return false
   if (trimmed.includes('$__SUB__') || trimmed.includes('`')) return true
-  return /\$(?:\{[^}]*\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])/.test(trimmed)
+  const first = trimmed.split(/\s+/)[0] ?? ''
+  return /^\$(?:\{[^}]*\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])$/.test(first)
 }
 
-/** `eval` (including behind `command`/`builtin`) joins its arguments into the script bash parses next. */
+/** `eval` joins its arguments with spaces into the script bash parses next. */
 function evalScriptOf(words: readonly string[]): string | null {
-  const { head, args } = unwrapStatementHead(words)
+  const { head, args } = statementHead(words)
   if (head !== 'eval' || args.length === 0) return null
   return args.join(' ')
 }
@@ -535,73 +535,43 @@ function destinationNamesProtected(target: string, curDir = '', cases: readonly
   return false
 }
 
-/** All output targets a read-only head writes (handles repeated flags and `--`). */
-function outputTargetsOf(head: string, args: readonly string[], words: readonly string[]): string[] {
+/** The output target a read-only head writes, or null when it writes none. */
+function outputTargetOf(head: string, args: readonly string[], words: readonly string[]): string | null {
   if (head === 'sed') {
-    return sedWriteTargets(args, words)
+    return sedWriteTarget(args, words)
   }
   if (head === 'sort') {
-    const out: string[] = []
     for (let i = 0; i < args.length; i += 1) {
       const arg = args[i] ?? ''
-      if (arg === '--') break
-      if (arg === '-o' || arg === '--output') {
-        if (args[i + 1] !== undefined) out.push(args[i + 1] ?? '')
-        i += 1
-        continue
-      }
-      if (arg.startsWith('--output=')) { out.push(arg.slice('--output='.length)); continue }
-      if (/^-[a-zA-Z]*o$/.test(arg)) {
-        if (args[i + 1] !== undefined) out.push(args[i + 1] ?? '')
-        i += 1
-        continue
-      }
-      if (/^-[a-zA-Z]*o./.test(arg) && !arg.startsWith('--')) out.push(arg.slice(arg.indexOf('o') + 1))
+      if (arg === '-o' || arg === '--output') return args[i + 1] ?? null
+      if (arg.startsWith('--output=')) return arg.slice('--output='.length)
+      if (/^-[a-zA-Z]*o$/.test(arg)) return args[i + 1] ?? null
+      if (/^-[a-zA-Z]*o./.test(arg) && !arg.startsWith('--')) return arg.slice(arg.indexOf('o') + 1)
     }
-    return out
+    return null
   }
   if (head === 'tree') {
-    const out: string[] = []
-    for (let i = 0; i < args.length; i += 1) {
-      const arg = args[i] ?? ''
-      if (arg === '--') break
-      if (arg === '-o' && args[i + 1] !== undefined) {
-        out.push(args[i + 1] ?? '')
-        i += 1
-      } else if (arg.startsWith('-o') && !arg.startsWith('--') && arg.length > 2) {
-        out.push(arg.slice(2))
-      }
-    }
-    return out
+    const index = args.indexOf('-o')
+    return index >= 0 ? (args[index + 1] ?? null) : null
   }
   if (head === 'git') {
-    const out: string[] = []
-    for (let i = 0; i < args.length; i += 1) {
-      const arg = args[i] ?? ''
-      if (arg === '--') break
-      if (arg.startsWith('--output=')) out.push(arg.slice('--output='.length))
-      else if (arg === '--output' && args[i + 1] !== undefined) {
-        out.push(args[i + 1] ?? '')
-        i += 1
-      }
-    }
-    return out
+    const flag = args.find(arg => arg.startsWith('--output'))
+    if (!flag) return null
+    return flag.includes('=') ? flag.slice(flag.indexOf('=') + 1) : (args[args.indexOf(flag) + 1] ?? null)
   }
   if (head === 'xxd') {
-    // `-` is the stdin placeholder, not a flag; after `--` every token is an operand.
+    // `-` is the stdin placeholder, not a flag: `xxd -r -p - out` still names out.
     const operands: string[] = []
     const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
-    let afterDoubleDash = false
     for (let index = 0; index < args.length; index += 1) {
       const arg = args[index] ?? ''
-      if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
-      if (!afterDoubleDash && valueFlags.has(arg)) { index += 1; continue }
-      if (afterDoubleDash || arg === '-' || !arg.startsWith('-')) operands.push(arg)
+      if (valueFlags.has(arg)) { index += 1; continue }
+      if (arg === '-' || !arg.startsWith('-')) operands.push(arg)
     }
     const out = operands[1] ?? ''
-    return args.some(arg => /^-[a-zA-Z]*r/.test(arg)) && out !== '' && out !== '-' ? [out] : []
+    return args.some(arg => /^-[a-zA-Z]*r/.test(arg)) && out !== '' && out !== '-' ? out : null
   }
-  return []
+  return null
 }
 
 /** Drop env assignments and command wrappers so the real head is visible. */
@@ -637,7 +607,6 @@ const SCRIPT_WRITE_PRIMITIVE = new RegExp(
     '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
     '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*(?:mode\\s*=\\s*)?[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
     '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
-    '|File\\.write|IO\\.write|file_put_contents|Deno\\.write(?:Text)?File(?:Sync)?|Deno\\.remove(?:Sync)?',
     '|child_process|subprocess',
     '|(?:^|[^0-9&])>>?\\s',
   ].join(''),
@@ -689,8 +658,9 @@ function editorVerdict(
   if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) return 'write'
   if (head === 'sed' && sedUsesScriptFile(args)) return 'unknown'
   // A `sed` script can write a file without `-i`: `s///w out`, `1w out`, `1wout`.
-  if (outputTargetsOf(head, args, words).some(output => targetNamesOrResolvesProtected(output, curDir, cases))) return 'write'
-  if (head !== 'sed' && args.some(arg => /^-[a-zA-Z]*[eE]/.test(arg) && !arg.startsWith('--'))) {
+  const output = outputTargetOf(head, args, words)
+  if (output !== null && targetNamesOrResolvesProtected(output, curDir, cases)) return 'write'
+  if (head !== 'sed' && args.some(arg => /^-[a-zA-Z]*[eE]$/.test(arg))) {
     if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
     return plainOperands(args).some(operand => targetNamesOrResolvesProtected(operand, curDir, cases)) ? 'write' : 'read'
   }
@@ -709,6 +679,7 @@ function copyWriteEntry(args: readonly string[], curDir: string, cases: readonly
     if (resolved) return resolved
     if (destinationNamesProtected(ofTarget, curDir, cases)) return 'dir-write'
   }
+  const explicitDir = targetDirectoryOf(args)
   const recursive = args.some(arg => RECURSIVE_COPY_FLAG.test(arg))
   const checkCaseRootDest = (dest: string, sources: readonly string[]): ProtectedFile | 'dir-write' | null => {
     if (curDir === '' || cases.length === 0) return null
@@ -722,17 +693,11 @@ function copyWriteEntry(args: readonly string[], curDir: string, cases: readonly
     if (recursive) return ROOT_PROTECTED_FILES[0] ?? 'dir-write'
     return null
   }
-  const explicitDirs = targetDirectoriesOf(args)
-  if (explicitDirs.length > 0) {
-    for (const explicitDir of explicitDirs) {
-      if (explicitDir === '') continue
-      const resolved = resolvedProtectedEntry(explicitDir, curDir, cases)
-      if (resolved) return resolved
-      if (destinationNamesProtected(explicitDir, curDir, cases)) return 'dir-write'
-      const rootHit = checkCaseRootDest(explicitDir, operands.filter(a => !a.startsWith('-')))
-      if (rootHit) return rootHit
-    }
-    return null
+  if (explicitDir !== '') {
+    const resolved = resolvedProtectedEntry(explicitDir, curDir, cases)
+    if (resolved) return resolved
+    if (destinationNamesProtected(explicitDir, curDir, cases)) return 'dir-write'
+    return checkCaseRootDest(explicitDir, operands.filter(a => !a.startsWith('-')))
   }
   const nonFlagOperands = operands.filter(arg => !arg.startsWith('if=') && !arg.startsWith('-'))
   const destination = nonFlagOperands.at(-1)
@@ -752,19 +717,15 @@ function copyVerdict(args: readonly string[], curDir: string, cases: readonly st
   const operands = plainOperands(args)
   const ofTarget = operands.find(arg => arg.startsWith('of='))?.slice(3) ?? ''
   if (ofTarget !== '' && namesProtectedFragment(ofTarget)) return 'write'
-  const explicitDirs = targetDirectoriesOf(args)
-  if (explicitDirs.some(dir => dir !== '' && namesProtectedFragment(dir))) return 'write'
+  const explicitDir = targetDirectoryOf(args)
+  if (explicitDir !== '' && namesProtectedFragment(explicitDir)) return 'write'
   const dest = operands.filter(arg => !arg.startsWith('if=') && !arg.startsWith('-')).at(-1) ?? ''
   return dest !== '' && namesProtectedFragment(dest) ? 'write' : 'read'
 }
 
-const READ_ONLY_PYTHON_MODULES = new Set(['json.tool', 'pydoc', 'http.server'])
-
 /** An interpreter: a write primitive writes; `-m <module>` distinguishes read-only modules vs file-writing invocations. */
 function interpreterWriteEntry(args: readonly string[], text: string, curDir: string, cases: readonly string[]): ProtectedFile | 'write' | null {
-  const isInlineScript = args.some(arg => /^-(?:c|e|E|r)/.test(arg) && !arg.startsWith('--'))
-    || args.some(arg => /^--eval(?:=|$)/.test(arg))
-    || args[0] === 'eval'
+  const isInlineScript = args.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))
   const pyInfo = pythonModuleWriteInfo(args)
   if (pyInfo) {
     if (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile') return 'write'
@@ -774,7 +735,6 @@ function interpreterWriteEntry(args: readonly string[], text: string, curDir: st
       if (mentionsProtectedPath(target)) return 'write'
     }
     if (pyInfo.hasExplicitWriteFlag) return 'write'
-    if (!READ_ONLY_PYTHON_MODULES.has(pyInfo.moduleName)) return 'write'
     return null
   }
   if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
@@ -813,35 +773,29 @@ function awkMutatesFile(args: readonly string[]): boolean {
   return false
 }
 
-const DANGEROUS_ENV_EXEC_RE = /^(?:GIT_EXTERNAL_DIFF|GIT_PAGER|PAGER|LESSOPEN|LESSCLOSE|EDITOR|VISUAL)=/
-
 function classifyStatement(words: readonly string[], curDir = '', cases: readonly string[] = []): MutationVerdict {
   const { head, args } = statementHead(words)
   const text = words.join(' ')
-  if (words.some(word => DANGEROUS_ENV_EXEC_RE.test(word))) return 'unknown'
   if (redirectWritesProtected(words, curDir, cases)) return 'write'
   if (CASE_CLI_BASENAMES.has(head)) return caseCliVerdict(args)
   if ((head === 'echo' || head === 'printf') && nestedShellBodies(text).length === 0 && !writesUnresolvableTarget(words)) {
     return 'read'
   }
   if (head === 'git') {
-    if (args.some(arg => arg === '-c' || arg === '--config-env' || arg.startsWith('--config-env=') || arg === '--ext-diff')) {
-      return 'unknown'
-    }
+    if (args.some(arg => arg === '-c' || arg === '--config-env' || arg.startsWith('--config-env='))) return 'unknown'
     const sub = gitSubcommand(args)
     if (sub === 'apply' && args.some(a => ['--check', '--stat', '--numstat', '--summary'].includes(a))) return 'read'
     if (!READ_ONLY_GIT.has(sub)) return 'unknown'
-    return outputTargetsOf(head, args, words).some(target => targetNamesOrResolvesProtected(target, curDir, cases)) ? 'write' : 'read'
+    const target = outputTargetOf(head, args, words)
+    return target !== null && targetNamesOrResolvesProtected(target, curDir, cases) ? 'write' : 'read'
   }
   if (READ_ONLY_COMMANDS.has(head)) {
     if (head === 'find') return findVerdict(args)
     if (AWK_HEADS.has(head) && awkMutatesFile(args)) return 'unknown'
-    // `rg --pre <program>` and `sort --compress-program=<prog>` execute arbitrary programs.
+    // `rg --pre <program>` executes an arbitrary program.
     if (head === 'rg' && args.some(arg => arg === '--pre' || arg.startsWith('--pre=') || arg === '--pre-glob')) return 'unknown'
-    if (head === 'sort' && args.some(arg => arg === '--compress-program' || arg.startsWith('--compress-program='))) {
-      return 'unknown'
-    }
-    return outputTargetsOf(head, args, words).some(target => targetNamesOrResolvesProtected(target, curDir, cases)) ? 'write' : 'read'
+    const target = outputTargetOf(head, args, words)
+    return target !== null && targetNamesOrResolvesProtected(target, curDir, cases) ? 'write' : 'read'
   }
   if (DESTRUCTIVE_HEADS.has(head)) return 'write'
   if (head === 'sed' || head === 'perl' || head === 'ruby') {
@@ -924,13 +878,15 @@ function namesProtectedFragment(word: string): boolean {
 function writesUnresolvableTarget(statement: readonly string[]): boolean {
   if (redirectTargets(statement).some(target => namesProtectedFragment(target))) return true
   const { head, args } = statementHead(statement)
-  if (outputTargetsOf(head, args, statement).some(out => namesProtectedFragment(out))) return true
+  const out = outputTargetOf(head, args, statement)
+  if (out !== null && namesProtectedFragment(out)) return true
   if (head === 'dd') {
     const ofTarget = plainOperands(args).find(arg => arg.startsWith('of='))?.slice(3) ?? ''
     return ofTarget !== '' && namesProtectedFragment(ofTarget)
   }
   if (head === 'cp') {
-    if (targetDirectoriesOf(args).some(dir => dir !== '' && namesProtectedFragment(dir))) return true
+    const explicitDir = targetDirectoryOf(args)
+    if (explicitDir !== '' && namesProtectedFragment(explicitDir)) return true
     const dest = plainOperands(args).filter(arg => !arg.startsWith('-')).at(-1) ?? ''
     return dest !== '' && namesProtectedFragment(dest)
   }
@@ -956,7 +912,8 @@ function resolvedStatementMatch(statement: readonly string[], curDir: string, ca
     if (cpHit === 'dir-write') return PROTECTED_WRITE_FILES[0] ?? null
   }
   if (head === 'sed' || head === 'perl' || head === 'ruby') {
-    for (const out of outputTargetsOf(head, args, statement)) {
+    const out = outputTargetOf(head, args, statement)
+    if (out) {
       const hit = resolvedProtectedEntry(out, curDir, cases)
       if (hit) return hit
     }
@@ -1016,10 +973,7 @@ function targetTouchesAnyCase(targetDir: string, curDir: string, cases: readonly
 
 function isReadOnlyArchiveOrPatch(head: string, args: readonly string[]): boolean {
   if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
-    if (args.some(a => a === '--remove-files' || a === '--checkpoint-action' || a.startsWith('--checkpoint-action=')
-      || a === '--use-compress-program' || a.startsWith('--use-compress-program=') || /^-I/.test(a))) {
-      return false
-    }
+    if (args.some(a => a === '--remove-files')) return false
     const hasList = args.some(a => a === '--list' || (/^-[^-]*t/.test(a) && !/^-[^-]*[xcru]/.test(a)))
     const hasMut = args.some(a => /^--(?:extract|get|create|append|update|to-command)/.test(a) || /^-[^-]*[xcru]/.test(a))
     if (hasList && !hasMut) return true
@@ -1050,7 +1004,7 @@ export function archiveTargetDir(head: string, args: readonly string[], curDir:
   if (head === '7z' || head === '7za' || head === '7zz') return extractFlagDir(args, 'o', 'output') ?? curDir
   if (head === 'cpio' || head === 'pax') return extractFlagDir(args, 'D', 'directory') ?? curDir
   if (head === 'rsync') {
-    const explicit = targetDirectoriesOf(args).at(-1) ?? ''
+    const explicit = targetDirectoryOf(args)
     if (explicit !== '') return explicit
     const pos = plainOperands(args).filter(a => !a.startsWith('-'))
     return pos.at(-1) ?? curDir
@@ -1098,10 +1052,9 @@ function scriptFilesTouched(
     }
     if (file.head === 'sed') {
       for (const line of file.content.split('\n')) {
-        for (const target of sedWriteTargets([line], [line])) {
-          if (targetNamesOrResolvesProtected(target, curDir, cases)) {
-            return { touched: true, entry: null }
-          }
+        const target = sedWriteTarget([line], [line])
+        if (target !== null && targetNamesOrResolvesProtected(target, curDir, cases)) {
+          return { touched: true, entry: null }
         }
       }
       continue
@@ -1152,20 +1105,6 @@ function statementTouchesProtected(
   if (archivePatchMutatesCase(head, args, curDir, cases)) {
     return { touched: true, entry: null }
   }
-  if (statement.some(word => DANGEROUS_ENV_EXEC_RE.test(word))) {
-    return { touched: true, entry: null }
-  }
-  if ((head === 'tar' || head === 'bsdtar' || head === 'gtar')
-    && args.some(a => a === '--checkpoint-action' || a.startsWith('--checkpoint-action=')
-      || a === '--use-compress-program' || a.startsWith('--use-compress-program=') || /^-I/.test(a))) {
-    return { touched: true, entry: null }
-  }
-  if (head === 'sort' && args.some(a => a === '--compress-program' || a.startsWith('--compress-program='))) {
-    return { touched: true, entry: null }
-  }
-  if (head === 'git' && args.some(a => a === '--ext-diff')) {
-    return { touched: true, entry: null }
-  }
   if (cases.length > 0 && INTERPRETER_HEADS.has(head)) {
     const stmtText = statement.join(' ')
     const modHit = interpreterWriteEntry(args, stmtText, curDir, cases)
```

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`isReadOnlyArchiveOrPatch`, `classifyStatement`）
- `tests/hitl/bash-differential.e2e.ts`
