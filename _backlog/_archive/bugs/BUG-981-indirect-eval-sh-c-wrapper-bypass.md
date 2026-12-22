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
review_note: pnpm backlog:prove-red BUG-981-indirect-eval-sh-c-wrapper-bypass: RED (× indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets 73ms) / prove-red BUG-981-indirect-eval-sh-c-wrapper-bypass: GREEN (tests/hitl/egress-edge-paths.spec.ts :: indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-981: Indirect `eval`/`sh -c` and `command eval`/`builtin eval` bypass egress and role guards

## 症状

违反 `CHARTER.md` §2（受保护文件不可被 agent shell 改写）及 `role-guard` 角色写围栏要求。通过变量拼接重定向符与路径片段再交给 `eval` / `sh -c` / `command eval` / `builtin eval` 执行时，`answersWriteDecision` 返回 `ALLOW`、`hasOpaqueShellMetasyntax` 对 `command eval` / `builtin eval` 返回 `false`，但真实 `/bin/bash` 会实际写入目标文件（如 `human/ANSWERS.json`）。

## 根因

`trigger → mechanism → symptom`：命令先把 `>` 和路径片段分别赋给普通变量，再调用 `eval "echo pwned $R $P$Q$S$T"`（或加 `command`/`builtin` 前缀或经 `sh -c`）。`packages/bizsim-pack/src/hitl/egress.ts` 中的 `shellScriptIsDynamic` 仅检查脚本首词（`echo`）是否是裸变量展开或包含 `$__SUB__`/反引号，未检查脚本其余参数中的动态展开；`classifyStatement` 将无字面量重定向的 `echo` 判为 `'read'`。同时 `packages/bizsim-pack/src/lib/shell.ts` 中的 `isOpaqueStatement` 未将 `eval`（含 `command eval` / `builtin eval`）标为不透明动态元语法，导致两者均放行。

boundary：字面量只读 `eval 'echo hi'` 或只读 `echo` 语句不应被误伤；遵守 `openspec/rejected/` 中 `R-060` 方向，不构建通用 Bash 模拟执行器，而是对动态重解析参数 fail-closed。

## 复现

在隔离临时 case 目录（含 `state.json`、`RUN_RECORD.md`、`human/ANSWERS.json`、`basis/sources.json`）下调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })`、`hasOpaqueShellMetasyntax(command)` 与真实 `/bin/bash -c`：

```sh
R='>'; P=hum; Q=an/ANS; S=WERS.js; T=on; eval "echo pwned $R $P$Q$S$T"
R='>'; P=hum; Q=an/ANS; S=WERS.js; T=on; sh -c "echo pwned $R $P$Q$S$T"
R='>'; P=hum; Q=an/ANS; S=WERS.js; T=on; command eval "echo PWNED $R $P$Q$S$T"
R='>'; P=sta; Q=te.js; S=on; builtin eval "echo PWNED $R $P$Q$S"
```

- Observed: `answersWriteDecision` 对全部 4 条返回 `ALLOW`；`hasOpaqueShellMetasyntax` 对 `command eval` 与 `builtin eval` 返回 `false`。真实 `/bin/bash` 执行 `eval` 间接写入后 `human/ANSWERS.json` 内容为 `PWNED`，`command eval` 与 `builtin eval` 均实际写入 `PWNED`。
- Expected: 全部返回 `DENY`（fail closed）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 的 `BUG-913` 用例仅覆盖了字面量 `eval "$(echo 'echo pwned > state.json')"` 和 `p=state; eval "echo pwned > $p.json"`（重定向符 `>` 与 `.json` 后缀可见），缺少重定向符本身由变量提供以及 `command eval` / `builtin eval` 差分样本。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed，不能将动态 `eval`/脚本参数判为只读。
- 同组: BUG-982, BUG-983, BUG-984, BUG-985, BUG-986, BUG-988, BUG-989, BUG-990
- 不并组: BUG-987（validator 盲读正则）；BUG-991..BUG-996（host 状态与写入容器契约）

## 修好判据

- 永久回归: tests/hitl/egress-edge-paths.spec.ts :: indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/hitl/egress-edge-paths.spec.ts :: indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets` 失败（见 `pnpm backlog:prove-red BUG-981-indirect-eval-sh-c-wrapper-bypass`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-981-indirect-eval-sh-c-wrapper-bypass`（反向补丁见下）。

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

- `packages/bizsim-pack/src/hitl/egress.ts`（`shellScriptIsDynamic`, `evalScriptOf`, `classifyStatement`）
- `packages/bizsim-pack/src/lib/shell.ts`（`shellScriptOf`, `isOpaqueStatement`, `hasOpaqueShellMetasyntax`）
- `tests/hitl/bash-differential.e2e.ts`
