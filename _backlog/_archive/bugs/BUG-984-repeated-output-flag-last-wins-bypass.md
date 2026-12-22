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
review_note: pnpm backlog:prove-red BUG-984-repeated-output-flag-last-wins-bypass: RED (× repeated output flags fail closed on every target instead of only the first 77ms) / prove-red BUG-984-repeated-output-flag-last-wins-bypass: GREEN (tests/hitl/egress-edge-paths.spec.ts :: repeated output flags fail closed on every target instead of only the first); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-984: Repeated output flags (`sort -o`, `sed -e`, `git diff --output=`, `tree -o`, `cp -t`) bypass `egress.ts`

## 症状

违反 `CHARTER.md` §2 与 `egress.ts` 受保护文件写围栏。在同一个命令中先提供一个无害的输出参数（如 `/dev/null` 或 `/tmp/safe`），再提供第二个指向 `human/ANSWERS.json` 的输出参数时，`answersWriteDecision` 全部返回 `ALLOW`，但真实 `sort`/`sed`/`git diff`/`tree` 会实际写入第二个目标文件。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/egress.ts` 中的 `outputTargetOf`（`sort`、`tree`、`git`）、`copyWriteEntry` 以及 `packages/bizsim-pack/src/lib/shell.ts` 中的 `sedWriteTarget` 和 `targetDirectoryOf`（`cp -t`）均在命中**第一个**输出选项后立即 `return`。后续选项被忽略，语句被 `classifyStatement` 判为 `'read'`，随后在 `statementTouchesProtected` 中直接短路返回 `{ touched: false }`，绕过了 `mentionsProtectedPath` 兜底检查。

boundary：单一无害输出（如 `sort -o work/out.txt work/in.txt`）仍应放行。

## 复现

调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })` 并在隔离临时目录对照真实工具：

```sh
sort -o /dev/null -o human/ANSWERS.json payload.txt
sort --output=/tmp/safe --output=human/ANSWERS.json README.md
sed -e '1w/dev/null' -e '1whuman/ANSWERS.json' payload.txt
git diff --output=/tmp/safe --output=human/ANSWERS.json
tree -o /tmp/safe -o human/ANSWERS.json
cp -t /tmp/safe -t human/ /tmp/evil
```

- Observed: `answersWriteDecision` 对全部 6 条返回 `ALLOW`。真实工具验证：
  - `sort -o /dev/null -o human/ANSWERS.json payload.txt` 覆盖 `human/ANSWERS.json` 为 `PWNED`（`safe=MISSING`）；
  - `sed -e '1w/dev/null' -e '1whuman/ANSWERS.json' payload.txt` 覆盖 `human/ANSWERS.json` 为 `PWNED`（同时写入两个目标）；
  - `git diff --output=g_safe --output=g_real` 写入 `g_safe` 为 `0` 字节、`g_real` 为 `83` 字节（最后一次生效）；
  - `tree -o tr_safe -o tr_real .` 仅生成 `tr_real`（`tr_safe` 不存在）。
- Expected: 全部返回 `DENY`（`BIZSIM_HITL_SHELL_WRITE_DENIED`）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 仅测试了单个 `-o`/`-e`/`--output=`/`-t` 参数，未覆盖重复选项下的 last-wins / multi-output 差分行为。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed；所有输出参数（而非仅首个）均须参与判定。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: tests/hitl/egress-edge-paths.spec.ts :: repeated output flags fail closed on every target instead of only the first

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/hitl/egress-edge-paths.spec.ts :: repeated output flags fail closed on every target instead of only the first` 失败（见 `pnpm backlog:prove-red BUG-984-repeated-output-flag-last-wins-bypass`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-984-repeated-output-flag-last-wins-bypass`（反向补丁见下）。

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
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index cf641a1d..d1ed2d13 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -735,35 +735,16 @@ export function unwrapStatementHead(words: readonly string[]): { head: string; a
 /** Matches short bundled recursive copy flags (`-a`, `-r`, `-R`, `-af`, `-rf`, `-rL`) and long equivalents. */
 export const RECURSIVE_COPY_FLAG = /^-(?:[a-zA-Z]*[arR][a-zA-Z]*|-(?:archive|recursive))$/
 
-export function targetDirectoriesOf(args: readonly string[]): string[] {
-  const dirs: string[] = []
+/** Extract explicit target directory from `-t dir`, `-tdir`, or `--target-directory=dir`. */
+export function targetDirectoryOf(args: readonly string[]): string {
   for (let index = 0; index < args.length; index += 1) {
     const arg = args[index] ?? ''
-    if (arg === '--') break
-    if (arg === '--target-directory' || arg === '--target-directory=') {
-      dirs.push(args[index + 1] ?? '')
-      index += 1
-      continue
-    }
-    if (arg.startsWith('--target-directory=')) {
-      dirs.push(arg.slice('--target-directory='.length))
-      continue
-    }
-    if (/^-[a-zA-Z]*t$/.test(arg)) {
-      dirs.push(args[index + 1] ?? '')
-      index += 1
-      continue
-    }
-    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) {
-      dirs.push(arg.slice(arg.indexOf('t') + 1))
-    }
+    if (arg === '--target-directory' || arg === '--target-directory=') return args[index + 1] ?? ''
+    if (arg.startsWith('--target-directory=')) return arg.slice('--target-directory='.length)
+    if (/^-[a-zA-Z]*t$/.test(arg)) return args[index + 1] ?? ''
+    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) return arg.slice(arg.indexOf('t') + 1)
   }
-  return dirs
-}
-
-/** Extract explicit target directory from `-t dir`, `-tdir`, or `--target-directory=dir`. */
-export function targetDirectoryOf(args: readonly string[]): string {
-  return targetDirectoriesOf(args).at(-1) ?? ''
+  return ''
 }
 
 /** Details of a `python -m <module>` invocation and its output targets. */
@@ -962,7 +943,8 @@ function appendStatementTargets(
   }
   const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
   if (head === 'sort') {
-    for (const out of sortOutputTargets(args)) targets.push(resolve(out))
+    const out = sortOutputTarget(args)
+    if (out !== null) targets.push(resolve(out))
     return
   }
   if (head === 'xxd') {
@@ -989,7 +971,8 @@ function appendStatementTargets(
       for (const operand of operands) targets.push(resolve(operand))
     }
     if (head === 'sed') {
-      for (const sedOut of sedWriteTargets(args, statement)) targets.push(resolve(sedOut))
+      const sedOut = sedWriteTarget(args, statement)
+      if (sedOut) targets.push(resolve(sedOut))
     }
     return
   }
@@ -998,40 +981,27 @@ function appendStatementTargets(
   }
 }
 
-function sortOutputTargets(args: readonly string[]): string[] {
-  const out: string[] = []
+function sortOutputTarget(args: readonly string[]): string | null {
   for (let i = 0; i < args.length; i += 1) {
     const arg = args[i] ?? ''
-    if (arg === '-o' || arg === '--output') {
-      if (args[i + 1]) out.push(args[i + 1] ?? '')
-      i += 1
-      continue
-    }
-    if (arg.startsWith('--output=')) {
-      const value = arg.slice('--output='.length)
-      if (value) out.push(value)
-      continue
-    }
+    if (arg === '-o' || arg === '--output') return args[i + 1] ?? null
+    if (arg.startsWith('--output=')) return arg.slice('--output='.length)
     if (arg.startsWith('-') && !arg.startsWith('--') && arg.includes('o')) {
       const index = arg.indexOf('o')
-      const value = index === arg.length - 1 ? (args[i + 1] ?? '') : arg.slice(index + 1)
-      if (value) out.push(value)
-      if (index === arg.length - 1) i += 1
+      return index === arg.length - 1 ? (args[i + 1] ?? null) : arg.slice(index + 1)
     }
   }
-  return out
+  return null
 }
 
 function xxdRevertOutput(args: readonly string[]): string | null {
   if (!args.some(arg => /^-[a-zA-Z]*r/.test(arg))) return null
   const operands: string[] = []
   const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
-  let afterDoubleDash = false
   for (let i = 0; i < args.length; i += 1) {
     const arg = args[i] ?? ''
-    if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
-    if (!afterDoubleDash && valueFlags.has(arg)) { i += 1; continue }
-    if (afterDoubleDash || arg === '-' || !arg.startsWith('-')) operands.push(arg)
+    if (valueFlags.has(arg)) { i += 1; continue }
+    if (arg === '-' || !arg.startsWith('-')) operands.push(arg)
   }
   const out = operands[1] ?? ''
   return out !== '' && out !== '-' ? out : null
@@ -1093,19 +1063,9 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
     const target = expand(raw)
     return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
   }
-  // Subshell `(...)` scopes directory changes; fail closed on any subshell
-  // containing `cd`/`pushd`/`popd` (including nested parens) instead of
-  // emulating a stateful shell dir stack (`R-060`).
-  const codeOnly = shellCodeOnly(command)
-  const hasSubshellCd = /\([\s\S]*\b(?:cd|pushd|popd)\b[\s\S]*\)/.test(codeOnly)
-  if (hasSubshellCd) {
-    unresolved.push('<subshell-cd>')
-  }
   // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
   // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
-  const heredocBodies = shellHeredocBodies(command)
-  let heredocIdx = 0
-  for (const body of heredocBodies) {
+  for (const body of shellHeredocBodies(command)) {
     if (!WRITE_PRIMITIVE.test(body)) continue
     for (const literal of quotedPathLiterals(body)) targets.push(resolve(literal))
   }
@@ -1116,50 +1076,14 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
   }
   for (const statement of shellStatements(command)) {
     recordShellAssignments(statement, vars, expand)
-    const stmtHeredocs = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
-    const stmtBodies = stmtHeredocs > 0 ? heredocBodies.slice(heredocIdx, heredocIdx + stmtHeredocs) : []
-    heredocIdx += stmtHeredocs
     // Every redirect target is a write (including on `cd . > out`); a `<` source is a read.
     for (const target of redirectTargets(statement)) targets.push(resolve(target))
     const { head, args } = unwrapStatementHead(statement)
-    if (head === 'eval') {
-      const evalScript = args.join(' ')
-      if (evalScript !== '') {
-        const nested = shellWriteTargetsFrom(evalScript, cwd, baseDir, depth + 1)
-        targets.push(...nested.targets)
-        unresolved.push(...nested.unresolved)
-      }
-      continue
-    }
-    if (SCRIPT_SHELL_HEADS.has(head) && stmtBodies.length > 0) {
-      for (const body of stmtBodies) {
-        const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
-        targets.push(...nested.targets)
-        unresolved.push(...nested.unresolved)
-      }
-    }
     if (head === 'cd' || head === 'pushd') {
-      const firstOp = plainOperands(args)[0]
-      if (hasSubshellCd) {
-        unresolved.push('<subshell-cd>')
-        continue
-      }
-      if (head === 'pushd') {
-        unresolved.push('<pushd>')
-        continue
-      }
-      if (firstOp === '-') {
-        unresolved.push('<cd-prev>')
-        continue
-      }
       const next = shellCdTarget(args, cwd)
       if (next !== null) cwd = next
       continue
     }
-    if (head === 'popd') {
-      unresolved.push('<popd>')
-      continue
-    }
     appendStatementTargets(statement, command, cwd, resolve, targets, baseDir, depth, unresolved)
     for (const file of shellScriptFilesOfStatement(statement, command, cwd, baseDir, cwdStart)) {
       if (file.content === null) {
@@ -1611,7 +1535,8 @@ function scriptContentWriteTargets(
   }
   if (head === 'sed') {
     for (const line of content.split('\n')) {
-      for (const target of sedWriteTargets([line], [line])) {
+      const target = sedWriteTarget([line], [line])
+      if (target !== null) {
         targets.push(path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`))
       }
     }
@@ -1648,8 +1573,8 @@ export function shellStageOutputText(stage: string, cwd: string): string | null
   return null
 }
 
-/** Extract every destination file of `sed` `w`/`W` or `s///w` commands. */
-export function sedWriteTargets(args: readonly string[], words: readonly string[]): string[] {
+/** Extract the destination file of a `sed` `w`/`W` or `s///w` command, if any. */
+export function sedWriteTarget(args: readonly string[], words: readonly string[]): string | null {
   const candidates: string[] = []
   for (let index = 0; index < args.length; index += 1) {
     const arg = args[index] ?? ''
@@ -1663,42 +1588,25 @@ export function sedWriteTargets(args: readonly string[], words: readonly string[
       candidates.push(arg.slice('--expression='.length))
       continue
     }
-    if (arg.startsWith('-e') && !arg.startsWith('--') && arg.length > 2) {
-      candidates.push(arg.slice(2))
-      continue
-    }
     if (!arg.startsWith('-')) candidates.push(arg)
   }
   candidates.push(words.slice(1).join(' '))
-  const found: string[] = []
-  const seen = new Set<string>()
-  const pushTarget = (value: string | undefined): void => {
-    if (!value || seen.has(value)) return
-    seen.add(value)
-    found.push(value)
-  }
   for (const script of candidates) {
-    for (const broad of script.matchAll(/(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/g)) {
-      pushTarget(broad[1])
-    }
+    const broad = /(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/.exec(script)
+    if (broad?.[1]) return broad[1]
     for (const part of script.split(/[;\n]/)) {
       const sub = part.trim()
       if (!sub) continue
       // Substitute flag form: `s/pat/repl/[flags]w out` (handles `iw`, `gw`, `mw`, `ew`, etc.)
       const subPat = /^(?:\d+|\$|,|\/(?:\\\/|[^/])*\/|\s)*s(.)(?:\\.|(?!\1).)*\1(?:\\.|(?!\1).)*\1[A-Za-z0-9\s]*[wW]\s*([^\s;'"}]+)/
       const subMatch = subPat.exec(sub)
-      if (subMatch?.[2]) { pushTarget(subMatch[2]); continue }
+      if (subMatch?.[2]) return subMatch[2]
       // Address + w/W form (disallow leading command letters like `s/wood/`): `1wstate.json`, `/x/!w out`, `{w out}`
       const addrMatch = /^(?:\d+|\$|\.|,|\/(?:\\\/|[^/])*\/|!|\{|\s)*(?:w|W)\s*([^\s;'"}]+)/.exec(sub)
-      if (addrMatch?.[1]) pushTarget(addrMatch[1])
+      if (addrMatch?.[1]) return addrMatch[1]
     }
   }
-  return found
-}
-
-/** Extract the destination file of a `sed` `w`/`W` or `s///w` command, if any. */
-export function sedWriteTarget(args: readonly string[], words: readonly string[]): string | null {
-  return sedWriteTargets(args, words)[0] ?? null
+  return null
 }
 
 const HEREDOC_MARKER = /<<-?\s*(?:'([^'\n]*)'|"([^"\n]*)"|\\([A-Za-z_][A-Za-z0-9_]*)|([A-Za-z_][A-Za-z0-9_]*))/g
@@ -1873,46 +1781,25 @@ export function shellPipelines(command: string): string[] {
   return stages.filter(stage => stage.trim() !== '')
 }
 
-/** The script a shell wrapper runs (`sh -c '<script>'`, `bash -ce '<script>'`, etc.), or null. */
+/** The script a shell wrapper runs (`sh -c '<script>'`), or null. */
 function shellScriptOf(head: string, args: readonly string[]): string | null {
   const shells = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
   if (!shells.has(head)) return null
   for (let index = 0; index < args.length - 1; index += 1) {
-    const arg = args[index] ?? ''
-    if (/^-(?=[a-z]*c)[a-z]+$/i.test(arg) || /^-command$/i.test(arg)) {
-      return args[index + 1] === '--' ? (args[index + 2] ?? null) : (args[index + 1] ?? null)
-    }
+    if (/^-[a-z]*c$/i.test(args[index] ?? '') || /^-command$/i.test(args[index] ?? '')) return args[index + 1] ?? null
   }
   return null
 }
 
 const INLINE_INTERPRETERS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
 const INLINE_WRITE = new RegExp([
-  'writeFileSync|writeFile|writeTextFileSync|writeTextFile|appendFileSync|appendFile|unlinkSync|unlink',
+  'writeFileSync|writeFile|appendFileSync|appendFile|unlinkSync|unlink',
   '|renameSync|rename|rmSync|rm\\(|truncateSync|truncate|execFileSync|execSync|exec\\(|spawn\\(|spawnSync',
   '|copyFileSync|copyFile|createWriteStream|write_text|write_bytes|json\\.dump',
-  '|file_put_contents|fwrite|File\\.write',
   '|os\\.(?:system|remove|unlink|rename|replace|rmdir|mkfifo|mknod|symlink|link|chmod)|shutil\\.(?:copy|copy2|copyfile|move)',
-  '|open\\s*\\([^)]*[\\u0027"][wax]|open\\s+[^,]+,\\s*[\\u0027"]>',
+  '|open\\s*\\([^)]*[\\u0027"][wax]',
 ].join(''))
 
-function inlineScriptBody(head: string, args: readonly string[]): string | null {
-  if (head === 'deno' && args[0] === 'eval') return args.slice(1).join(' ')
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (arg === '--') break
-    if (/^-(?:c|e|E|r)$/.test(arg) || /^--eval$/.test(arg)) return args[i + 1] ?? ''
-    if (/^--eval=/.test(arg)) return arg.slice('--eval='.length)
-    if (head === 'php' && arg.startsWith('-r') && arg.length > 2) return arg.slice(2)
-    if ((head === 'perl' || head === 'ruby' || head === 'node' || head === 'nodejs' || head === 'python' || head === 'python3')
-      && /^-[a-zA-Z]*[ceE].+/.test(arg) && !arg.startsWith('--')) {
-      const m = /[ceE]([\s\S]+)$/.exec(arg)
-      return m?.[1] ?? ''
-    }
-  }
-  return null
-}
-
 /**
  * Paths an inline script writes: its quoted literals, when the script holds a
  * write primitive. A literal is a path only if it has no whitespace and is not
@@ -1926,8 +1813,10 @@ function inlineScriptBody(head: string, args: readonly string[]): string | null
  */
 function inlineScriptTargets(head: string, args: readonly string[], cwd: string): string[] {
   if (!INLINE_INTERPRETERS.has(head)) return []
-  const script = inlineScriptBody(head, args)
-  if (script === null || !INLINE_WRITE.test(script)) return []
+  const flagIndex = args.findIndex(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))
+  if (flagIndex < 0) return []
+  const script = args[flagIndex + 1] ?? ''
+  if (!INLINE_WRITE.test(script)) return []
   const targets: string[] = []
   for (const match of script.matchAll(/['"]([^'"]+)['"]/g)) {
     const literal = (match[1] ?? '').trim()
@@ -2162,9 +2051,6 @@ function isOpaqueStatement(words: readonly RawShellWord[]): boolean {
   if (validFnName && (headWord.rawHasParenPair || (words[index + 1]?.rawHasParenPair === true && words[index + 1]?.text === '()'))) return true
   if (OPAQUE_META_BUILTINS.has(head)) return true
   const args = words.slice(index + 1).map(word => word.text)
-  if ((head === 'read' || head === 'printf') && args.some(arg => /\[[^\]]*(?:\$\(|`)/.test(arg))) {
-    return true
-  }
   if (NAMEREF_BUILTINS.has(head)) {
     for (const arg of args) {
       if (arg === '--') break
```

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`outputTargetOf`, `copyWriteEntry`, `classifyStatement`, `statementTouchesProtected`）
- `packages/bizsim-pack/src/lib/shell.ts`（`sedWriteTarget`, `targetDirectoryOf`）
- `tests/hitl/bash-differential.e2e.ts`
