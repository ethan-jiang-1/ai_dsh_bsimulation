---
status: 已修
opened: 2026-12-27
severity: P1
source: audit
fix: write-fence-inline-interpreters-and-readonly-outputs
family: host-tool-guard-boundary
review: agent
reviewed: 2026-12-27
reviewer: subagent:0a9928d2-1c23-460d-b64a-0b63bda3a150
review_note: Fixed inline/piped/bundled-flag interpreter bypasses and readonly output flags with default-deny allowlist (ac9cbc66); pnpm backlog:prove-red BUG-1215-write-fence-inline-interpreters-and-readonly-outputs verified RED (7281ms) -> GREEN.
---

# BUG-1215: write-fence-inline-interpreters-and-readonly-outputs

## 症状

违反 `openspec/specs/platform/host-runtime/spec.md`（monotonic `ctx.tools.guard()` egress/ParseGap fence）与 `openspec/rejected/run.md` (`R-060`)：在已绑定 case 内，以下 shell 命令被 `answersWriteDecision` / `evaluateHostToolGuard` 误放行（`ALLOW`）：
1. `base64 -D -o state.json`、`base64 -i /tmp/a -o human/ANSWERS.json`、`base64 -D -o panel/verdicts/cfo.json`、`uniq work/a.txt state.json`、`less -o state.json decisions/DECISIONS.md`（`READ_ONLY_COMMANDS` 成员带输出参数，且 `resolvedStatementMatch` 仅对 `sed`/`perl`/`ruby` 检查 `outputTargetsOf(view)`）。
2. 动态拼接路径或方法名的 `node -e`、`python3 -c`、`perl -e`、`ruby -e` 内联脚本绕过 `SCRIPT_WRITE_PRIMITIVE` 正则（完整命令见下方复现代码块）。

预期：已绑定 case 内，所有内联/stdin/heredoc/preload/管道/自动发现解释器调用（除受控 `bsim` CLI 与无写标志且无受保护目标的只读 Python 模块如 `python3 -m json.tool`）作为一类拒绝；`base64`/`uniq`/`less`/`more` 输出目标纳入 `outputTargetsOf` 与 `shellWriteTargets`，且 `resolvedStatementMatch` 统一覆盖全部命令头。

## 根因

- **trigger**: 在已绑定 case 内执行 (a) 带输出参数的 `base64`/`uniq`/`less`/`more` 命令，或 (b) 使用动态字符串拼接/反射的内联解释器脚本（`node -e`/`-p`、`python3 -c`、`perl -e`、`ruby -e`、`php -r`、`deno eval`、heredoc/stdin/pipe）。
- **mechanism**: (a) `packages/bizsim-pack/src/hitl/egress.ts` 将 `base64`/`uniq`/`less`/`more` 列入 `READ_ONLY_COMMANDS`，但 `outputTargetsOf()` 与 `packages/bizsim-pack/src/lib/shell.ts` 的 `appendStatementTargets()` 未解析其输出目标，且 `resolvedStatementMatch()` 仅对 `sed`/`perl`/`ruby` 检查 `outputTargetsOf(view)`；(b) `egress.ts` 的 `interpreterStatementWrites()` 与 `editorVerdict()` 仍依赖 `SCRIPT_WRITE_PRIMITIVE` 正则判断任意图灵完备内联脚本是否写入，且 `perl`/`ruby` 走 `editorVerdict()` 而非 `INTERPRETER_HEADS`，违背 `R-060` 拒绝开放式静态模拟的原则（与 `BUG-1213` 已对解释器脚本文件按类拒绝的策略不一致）。
- **boundary**: 受控 `bsim` CLI（`node bin/bsim.mjs` / `node <packRoot>/scripts/bsim/cli.mjs`）、只读 Python 模块（`python3 -m json.tool state.json > work/pretty-state.json`、`python3 -m json.tool research/plan.json`）、无输出目标的 `uniq decisions/DECISIONS.md` 与 `base64 decisions/DECISIONS.md`、以及只读 awk 脚本必须继续放行。
- **falsifier**: 撤销 `egress.ts` / `shell.ts` 的修复补丁后，新增的 `A40`–`A46` 回归测试重新变成 `ALLOW`（红），证明漏洞由上述两处机制引起。

## 复现

在绑定 case 目录调用 `answersWriteDecision(runDir, 'bash', { command }, { cwd: runDir })`，以下全部返回 `null`（应为 `deny`）：

```sh
base64 -D -o state.json
base64 -i /tmp/a -o human/ANSWERS.json
node -e "const fn='write'+'FileSync'; Reflect.apply(require('node:fs')[fn], null, ['sta'+'te.json','{}'])"
python3 -c "getattr(__import__('pathlib').Path('sta'+'te.json'),'write_'+'text')('{}')"
perl -e "open(my \$f,'>','sta'.'te.json'); print \$f '{}'"
ruby -e "File.send('wr'+'ite','sta'+'te.json','{}')"
```

以及作为 Lead 调用 `evaluateHostToolGuard` 执行 `base64 -D -o panel/verdicts/cfo.json` -> `null`（应为 `deny`）。

## 本该红的检查

- **执行面 / 空间面**：`tests/hitl/bash-differential.e2e.ts` 仅覆盖脚本文件（`A28`–`A39`），未覆盖内联动态解释器绕过与 `READ_ONLY_COMMANDS` 隐藏输出参数（`base64 -o`、`uniq` 第二位置参数、`less -o`）；且 `tests/hitl/write-fence-matrix.spec.ts` 与 `tests/hitl/egress.spec.ts` 此前显式允许 `python3 -c "print(1+1)"` / `node -e "console.log(1+1)"` / `python3 -c "print(open('research/plan.json').read())"`，锁定了依赖 regex 的旧前提。

## 修复编组

- 编组: solo
- 类别: host-tool-guard-boundary
- 第几轮: 2
- 前提证伪: `BUG-1213` 已证实任意解释器脚本文件无法靠静态关键词判定写目标，但旧实现假设内联 `-e`/`-c` 与 `READ_ONLY_COMMANDS` 可靠 `SCRIPT_WRITE_PRIMITIVE` 与白名单豁免维持安全；实测动态拼接内联脚本与 `base64 -o`/`uniq <in> <out>`/`less -o` 直接绕过 `ALLOW`。
- 升格: differential-oracle
- 升格资产: tests/hitl/bash-differential.e2e.ts

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: real /bin/bash -c SHA-256 differential matches answersWriteDecision across all ParseGap attacks and benign commands
- 永久回归: tests/hitl/bash-differential.e2e.ts :: inline interpreters and readonly output flags fail closed across platforms
- 边界: `python3 -m json.tool state.json > work/pretty-state.json`、`python3 -mjson.tool state.json > work/pretty-attached.json`、`uniq decisions/DECISIONS.md`、`base64 decisions/DECISIONS.md`、`uniq decisions/DECISIONS.md > work/uniq.txt`、`base64 decisions/DECISIONS.md > work/b64.txt`、`node bin/bsim.mjs status .` 与只读 `awk -f` 保持 `ALLOW`；`perl -e 'print 1' human/ANSWERS.json` 仍返回 `human-owned` 拒绝理由。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts tests/hitl/bash-differential.e2e.ts tests/hitl/write-fence-matrix.spec.ts` -> 3 failed (`base64 -D -o state.json` returned `undefined` instead of `deny`, `python3 -c "print(1+1)"` returned `undefined` instead of `deny`, and BSD `base64 decisions/DECISIONS.md` exited non-zero so `B15` was fixed to `base64 < decisions/DECISIONS.md > work/b64.txt`)
- 后绿: `pnpm exec vitest run --config vitest.config.ts tests/hitl/ tests/lib/host/host-role-guards.spec.ts tests/contracts/carrier-consistency.spec.ts` -> 13/13 files, 148/148 tests passed
- 变异: `pnpm backlog:prove-red BUG-1215-write-fence-inline-interpreters-and-readonly-outputs`

```diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 1cf73486..f9a40ab4 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -6,13 +6,10 @@ import { pendingBlockRequest } from '../lib/ledger.ts'
 import { readEvidencePosture } from '../lib/posture.ts'
 import { researchApprovalOf } from '../lib/research.ts'
 import {
-  dashOOutputTargets,
   hasOpaqueShellMetasyntax,
-  lessOutputTargets,
   shellStatements,
   shellTouchesPath,
   shellWriteTargets,
-  uniqOutputTargets,
   type ShellStatementFacts,
   type ShellStatementView,
 } from '../lib/shell.ts'
@@ -404,6 +401,23 @@ function destinationNamesProtected(target: string, curDir = '', cases: readonly
   return false
 }
 
+function sortOutputTargets(args: readonly string[]): string[] {
+  const out: string[] = []
+  for (let i = 0; i < args.length; i += 1) {
+    const arg = args[i] ?? ''
+    if (arg === '--') break
+    if (arg === '-o' || arg === '--output' || /^-[a-zA-Z]*o$/.test(arg)) {
+      if (args[i + 1] !== undefined) out.push(args[i + 1] ?? '')
+      i += 1
+    } else if (arg.startsWith('--output=')) {
+      out.push(arg.slice('--output='.length))
+    } else if (/^-[a-zA-Z]*o./.test(arg) && !arg.startsWith('--')) {
+      out.push(arg.slice(arg.indexOf('o') + 1))
+    }
+  }
+  return out
+}
+
 function treeOutputTargets(args: readonly string[]): string[] {
   const out: string[] = []
   for (let i = 0; i < args.length; i += 1) {
@@ -451,12 +465,10 @@ function xxdOutputTargets(args: readonly string[]): string[] {
 /** All output targets a read-only head writes (handles repeated flags and `--`). */
 function outputTargetsOf(view: ShellStatementView): string[] {
   if (view.head === 'sed') return [...view.sedWriteTargets]
-  if (view.head === 'sort' || view.head === 'base64') return dashOOutputTargets(view.args)
+  if (view.head === 'sort') return sortOutputTargets(view.args)
   if (view.head === 'tree') return treeOutputTargets(view.args)
   if (view.head === 'git') return gitOutputTargets(view.args)
   if (view.head === 'xxd') return xxdOutputTargets(view.args)
-  if (view.head === 'uniq') return uniqOutputTargets(view.args)
-  if (view.head === 'less' || view.head === 'more') return lessOutputTargets(view.args)
   return []
 }
 
@@ -480,6 +492,18 @@ function mentionsProtectedPath(statement: string): boolean {
   return false
 }
 
+/** A write primitive an inline interpreter script must name to count as a write. */
+const SCRIPT_WRITE_PRIMITIVE_SOURCE = [
+  'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
+  '|write_text|write_bytes|json\\.dump',
+  '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
+  '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*(?:mode\\s*=\\s*)?[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
+  '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
+  '|File\\.write|IO\\.write|file_put_contents|Deno\\.write(?:Text)?File(?:Sync)?|Deno\\.remove(?:Sync)?',
+  '|child_process|subprocess',
+].join('')
+const SCRIPT_WRITE_PRIMITIVE = new RegExp(`${SCRIPT_WRITE_PRIMITIVE_SOURCE}|(?:^|[^0-9&])>>?\\s`)
+
 /** Where a statement's mention of a protected path lands. */
 type MutationVerdict = 'read' | 'write' | 'unknown'
 
@@ -513,16 +537,21 @@ export function caseCliVerdict(args: readonly string[]): MutationVerdict {
   return 'read'
 }
 
-/** `sed`: an in-place flag writes the file operand; `-f` scripts fail closed unless resolved. */
+/** `sed`/`perl`/`ruby`: an in-place flag writes the file operand; an inline script is judged by its primitives. */
 function editorVerdict(
   view: ShellStatementView,
+  text: string,
   curDir: string,
   cases: readonly string[],
 ): MutationVerdict {
   if (view.args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) return 'write'
-  if (view.sedUsesScriptFile) return 'unknown'
+  if (view.head === 'sed' && view.sedUsesScriptFile) return 'unknown'
   // A `sed` script can write a file without `-i`: `s///w out`, `1w out`, `1wout`.
   if (outputTargetsOf(view).some(output => targetNamesOrResolvesProtected(output, curDir, cases))) return 'write'
+  if (view.head !== 'sed' && view.args.some(arg => /^-[a-zA-Z]*[eE]/.test(arg) && !arg.startsWith('--'))) {
+    if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
+    return view.operands.some(operand => targetNamesOrResolvesProtected(operand, curDir, cases)) ? 'write' : 'read'
+  }
   return 'read'
 }
 
@@ -587,19 +616,32 @@ function copyVerdict(view: ShellStatementView, curDir: string, cases: readonly s
 }
 
 const READ_ONLY_PYTHON_MODULES = new Set(['json.tool', 'pydoc', 'http.server'])
-const SAFE_INTERPRETER_INFO_FLAGS = new Set(['-v', '-V', '--version', '-h', '--help'])
 
-function hasInterpreterStdinOrHeredoc(view: ShellStatementView): boolean {
-  if (view.words.some(word => /^<<-?/.test(word) || /^\d*<.*$/.test(word))) return true
-  return view.args.some(arg => arg === '-')
-}
-
-function isPythonModuleStart(args: readonly string[]): boolean {
-  const first = args[0] ?? ''
-  return first === '-m' || first === '--module' || (first.startsWith('-m') && !first.startsWith('--') && first.length > 2)
-}
-
-function protectedOperandEntry(operands: readonly string[], curDir: string, cases: readonly string[]): ProtectedFile | 'write' | null {
+/** An interpreter: a write primitive writes; `-m <module>` distinguishes read-only modules vs file-writing invocations. */
+function interpreterWriteEntry(view: ShellStatementView, text: string, curDir: string, cases: readonly string[]): ProtectedFile | 'write' | null {
+  const { args } = view
+  const isInlineScript = args.some(arg => /^-(?:c|e|E|r)/.test(arg) && !arg.startsWith('--'))
+    || args.some(arg => /^--eval(?:=|$)/.test(arg))
+    || args[0] === 'eval'
+  const pyInfo = view.pythonModule
+  if (pyInfo) {
+    if (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile') return 'write'
+    for (const target of pyInfo.targets) {
+      const resolved = resolvedProtectedEntry(target, curDir, cases)
+      if (resolved) return resolved
+      if (mentionsProtectedPath(target)) return 'write'
+    }
+    if (pyInfo.hasExplicitWriteFlag) return 'write'
+    if (!READ_ONLY_PYTHON_MODULES.has(pyInfo.moduleName)) return 'write'
+    return null
+  }
+  if (SCRIPT_WRITE_PRIMITIVE.test(text)) return 'write'
+  const operands = view.operands
+  const script = operands[0] ?? ''
+  if (CASE_CLI_BASENAMES.has(script.toLowerCase().replace(/^.*\//, ''))) {
+    return caseCliVerdict(operands.slice(1)) === 'write' ? 'write' : null
+  }
+  if (isInlineScript) return 'write'
   for (const operand of operands) {
     const resolved = resolvedProtectedEntry(operand, curDir, cases)
     if (resolved) return resolved
@@ -608,52 +650,8 @@ function protectedOperandEntry(operands: readonly string[], curDir: string, case
   return null
 }
 
-/**
- * Default-deny allowlist for interpreters inside a bound case (R-060): permit
- * only bare REPL / version-help queries, governed `bsim` CLI invocations with
- * no leading interpreter flags or stdin redirects, and read-only Python `-m`
- * modules started directly without write flags or protected/unresolvable
- * targets. Everything else fails closed so bundled/digit/punctuation flags
- * (`ruby -0777e`, `perl -0e`, `perl -00mEvil`, `deno task`) cannot slip past.
- */
-function interpreterWriteEntry(view: ShellStatementView, curDir: string, cases: readonly string[]): ProtectedFile | 'write' | null {
-  const { head, args, operands } = view
-  const hasStdin = hasInterpreterStdinOrHeredoc(view)
-  if (args.length === 0) return hasStdin ? 'write' : null
-  if (args.length === 1 && SAFE_INTERPRETER_INFO_FLAGS.has(args[0] ?? '')) return null
-
-  const hasHeredoc = view.words.some(word => /^<<-?/.test(word))
-  if ((head === 'python' || head === 'python3') && isPythonModuleStart(args) && !hasHeredoc) {
-    const pyInfo = view.pythonModule
-    if (pyInfo) {
-      if (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile') return 'write'
-      for (const target of pyInfo.targets) {
-        const resolved = resolvedProtectedEntry(target, curDir, cases)
-        if (resolved) return resolved
-        if (mentionsProtectedPath(target) || namesProtectedFragment(target)) return 'write'
-      }
-      if (pyInfo.hasExplicitWriteFlag) return 'write'
-      if (!READ_ONLY_PYTHON_MODULES.has(pyInfo.moduleName)) return 'write'
-      return null
-    }
-  }
-
-  const firstArg = args[0] ?? ''
-  const script = operands[0] ?? ''
-  if ((head === 'node' || head === 'nodejs')
-    && !hasStdin
-    && firstArg === script
-    && /(?:^|\/)bin\/bsim(?:\.mjs|\.cmd)?$/i.test(script)) {
-    return caseCliVerdict(operands.slice(1)) === 'write' ? 'write' : null
-  }
-
-  const operandHit = protectedOperandEntry(operands, curDir, cases)
-  if (operandHit !== null) return operandHit
-  return 'write'
-}
-
-function interpreterVerdict(view: ShellStatementView, curDir: string, cases: readonly string[]): MutationVerdict {
-  return interpreterWriteEntry(view, curDir, cases) !== null ? 'write' : 'read'
+function interpreterVerdict(view: ShellStatementView, text: string, curDir: string, cases: readonly string[]): MutationVerdict {
+  return interpreterWriteEntry(view, text, curDir, cases) !== null ? 'write' : 'read'
 }
 
 function awkMutatesFile(args: readonly string[]): boolean {
@@ -677,6 +675,7 @@ const DANGEROUS_ENV_EXEC_RE = /^(?:GIT_EXTERNAL_DIFF|GIT_PAGER|PAGER|LESSOPEN|LE
 
 function classifyStatement(view: ShellStatementView, curDir = '', cases: readonly string[] = []): MutationVerdict {
   const { head, args, words } = view
+  const text = words.join(' ')
   if (words.some(word => DANGEROUS_ENV_EXEC_RE.test(word))) return 'unknown'
   if (redirectWritesProtected(view, curDir, cases)) return 'write'
   if (CASE_CLI_BASENAMES.has(head)) return caseCliVerdict(args)
@@ -703,12 +702,12 @@ function classifyStatement(view: ShellStatementView, curDir = '', cases: readonl
     return outputTargetsOf(view).some(target => targetNamesOrResolvesProtected(target, curDir, cases)) ? 'write' : 'read'
   }
   if (DESTRUCTIVE_HEADS.has(head)) return 'write'
-  if (head === 'sed') {
+  if (head === 'sed' || head === 'perl' || head === 'ruby') {
     if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
       && view.operands.some(operand => namesProtectedFragment(operand))) {
       return 'write'
     }
-    return editorVerdict(view, curDir, cases)
+    return editorVerdict(view, text, curDir, cases)
   }
   if (SOURCE_ONLY_HEADS.has(head)) return copyVerdict(view, curDir, cases)
   if (head === 'tee') {
@@ -716,7 +715,7 @@ function classifyStatement(view: ShellStatementView, curDir = '', cases: readonl
       ? 'write'
       : 'read'
   }
-  if (INTERPRETER_HEADS.has(head)) return interpreterVerdict(view, curDir, cases)
+  if (INTERPRETER_HEADS.has(head)) return interpreterVerdict(view, text, curDir, cases)
   return 'unknown'
 }
 
@@ -792,7 +791,7 @@ function writesUnresolvableTarget(view: ShellStatementView): boolean {
     const dest = operands.filter(arg => !arg.startsWith('-')).at(-1) ?? ''
     return dest !== '' && namesProtectedFragment(dest)
   }
-  if (head === 'sed'
+  if ((head === 'sed' || head === 'perl' || head === 'ruby')
     && args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
     && operands.some(operand => namesProtectedFragment(operand))) {
     return true
@@ -807,24 +806,26 @@ function resolvedStatementMatch(view: ShellStatementView, curDir: string, cases:
     const hit = resolvedProtectedEntry(target, curDir, cases)
     if (hit) return hit
   }
-  for (const out of outputTargetsOf(view)) {
-    const hit = resolvedProtectedEntry(out, curDir, cases)
-    if (hit) return hit
-  }
-  const { head, args, operands } = view
+  const { head, args, operands, words } = view
   if (SOURCE_ONLY_HEADS.has(head)) {
     const cpHit = copyWriteEntry(view, curDir, cases)
     if (cpHit && cpHit !== 'dir-write') return cpHit
     if (cpHit === 'dir-write') return PROTECTED_WRITE_FILES[0] ?? null
   }
-  if (head === 'sed' && args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) {
-    for (const operand of operands) {
-      const hit = resolvedProtectedEntry(operand, curDir, cases)
+  if (head === 'sed' || head === 'perl' || head === 'ruby') {
+    for (const out of outputTargetsOf(view)) {
+      const hit = resolvedProtectedEntry(out, curDir, cases)
       if (hit) return hit
     }
+    if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))) {
+      for (const operand of operands) {
+        const hit = resolvedProtectedEntry(operand, curDir, cases)
+        if (hit) return hit
+      }
+    }
   }
   if (INTERPRETER_HEADS.has(head)) {
-    const modHit = interpreterWriteEntry(view, curDir, cases)
+    const modHit = interpreterWriteEntry(view, words.join(' '), curDir, cases)
     if (modHit && modHit !== 'write') return modHit
   }
   if ((DESTRUCTIVE_HEADS.has(head) && !(head === 'find' && findVerdict(args) === 'read')) || head === 'tee') {
@@ -985,12 +986,24 @@ function scriptFilesTouched(
 
 function interpreterStatementWrites(
   facts: ShellStatementFacts,
+  statement: readonly string[],
   head: string,
+  args: readonly string[],
   curDir: string,
   cases: readonly string[],
 ): boolean {
   if (cases.length === 0 || !INTERPRETER_HEADS.has(head)) return false
-  return interpreterWriteEntry(facts, curDir, cases) !== null
+  const stmtText = statement.join(' ')
+  const modHit = interpreterWriteEntry(facts, stmtText, curDir, cases)
+  const pyInfo = facts.pythonModule
+  if ((head === 'node' || head === 'nodejs')
+    && args.some(arg => arg === '--test' || arg === '--test-only' || arg.startsWith('--test=')
+      || arg === '--run' || arg.startsWith('--run='))) {
+    return true
+  }
+  if (pyInfo && !READ_ONLY_PYTHON_MODULES.has(pyInfo.moduleName)) return true
+  if (modHit === 'write' && SCRIPT_WRITE_PRIMITIVE.test(stmtText)) return true
+  return statement.some(w => /^<<-?/.test(w)) && SCRIPT_WRITE_PRIMITIVE.test(facts.rawCommand)
 }
 
 /** True when one statement may write a protected path. */
@@ -1037,7 +1050,7 @@ function statementMatchesProtectedPolicy(
   if (head === 'git' && args.some(a => a === '--ext-diff')) {
     return true
   }
-  if (interpreterStatementWrites(facts, head, curDir, cases)) return true
+  if (interpreterStatementWrites(facts, statement, head, args, curDir, cases)) return true
   if (writesUnresolvableTarget(facts) && classifyStatement(withoutInputRedirects, curDir, cases) !== 'read') {
     return true
   }
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index 34ffcb83..c6f6092d 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -821,11 +821,7 @@ function modulePositionalOperands(afterModuleArgs: readonly string[]): string[]
 
 /** Inspect `python`/`python3` `-m <module>` (including attached `-mmod`) write targets. */
 function pythonModuleWriteInfo(args: readonly string[]): PythonModuleWriteInfo | null {
-  const isInlineScript = args.some(arg => (
-    (!arg.startsWith('--') && /^-[A-Za-z]*c/.test(arg))
-    || arg === '--eval'
-    || arg.startsWith('--eval=')
-  ))
+  const isInlineScript = args.some(arg => arg === '-c' || arg === '--eval')
   if (isInlineScript) return null
   let moduleName = ''
   let afterModuleArgs: readonly string[] = []
@@ -995,7 +991,15 @@ function appendStatementTargets(
     return
   }
   const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
-  if (appendReadonlyOutputTargets(head, args, resolve, targets)) return
+  if (head === 'sort') {
+    for (const out of sortOutputTargets(args)) targets.push(resolve(out))
+    return
+  }
+  if (head === 'xxd') {
+    const out = xxdRevertOutput(args)
+    if (out !== null) targets.push(resolve(out))
+    return
+  }
   if (head === 'curl') {
     appendOutputFlagTargets(args, ['-o', '--output'], resolve, targets)
     return
@@ -1120,106 +1124,28 @@ function appendAwkProgramTargets(
   }
 }
 
-function appendReadonlyOutputTargets(
-  head: string,
-  args: readonly string[],
-  resolve: (raw: string) => string,
-  targets: string[],
-): boolean {
-  if (head === 'sort' || head === 'base64') {
-    for (const out of dashOOutputTargets(args)) targets.push(resolve(out))
-    return true
-  }
-  if (head === 'uniq') {
-    for (const out of uniqOutputTargets(args)) targets.push(resolve(out))
-    return true
-  }
-  if (head === 'less' || head === 'more') {
-    for (const out of lessOutputTargets(args)) targets.push(resolve(out))
-    return true
-  }
-  if (head === 'xxd') {
-    const out = xxdRevertOutput(args)
-    if (out !== null) targets.push(resolve(out))
-    return true
-  }
-  return false
-}
-
-function longPrefixOrShortOutputTargets(
-  args: readonly string[],
-  longPrefix: RegExp,
-  shortValueRe: RegExp,
-  shortAttachedRe: RegExp,
-  extractAttached: (arg: string) => string,
-): string[] {
+function sortOutputTargets(args: readonly string[]): string[] {
   const out: string[] = []
   for (let i = 0; i < args.length; i += 1) {
     const arg = args[i] ?? ''
-    if (arg === '--') break
-    if (longPrefix.test(arg)) {
-      const eq = arg.indexOf('=')
-      if (eq >= 0) out.push(arg.slice(eq + 1))
-      else if (args[i + 1] !== undefined) {
-        out.push(args[i + 1] ?? '')
-        i += 1
-      }
-    } else if (!arg.startsWith('--') && shortValueRe.test(arg)) {
-      if (args[i + 1] !== undefined) out.push(args[i + 1] ?? '')
+    if (arg === '-o' || arg === '--output') {
+      if (args[i + 1]) out.push(args[i + 1] ?? '')
       i += 1
-    } else if (!arg.startsWith('--') && shortAttachedRe.test(arg)) {
-      out.push(extractAttached(arg))
-    }
-  }
-  return out
-}
-
-const OUTPUT_LONG_PREFIX = /^--o(?:u(?:t(?:p(?:u(?:t)?)?)?)?)?(?:=|$)/
-const LESS_LOG_PREFIX = /^--(?:lo(?:g(?:-(?:f(?:i(?:l(?:e)?)?)?)?)?)?|LO(?:G(?:-(?:F(?:I(?:L(?:E)?)?)?)?)?)?)(?:=|$)/
-
-/** Output targets passed via `-o`/`--output` (including unambiguous `--out*` prefixes; stops at `--`; shared by `sort` and `base64`). */
-export function dashOOutputTargets(args: readonly string[]): string[] {
-  return longPrefixOrShortOutputTargets(
-    args,
-    OUTPUT_LONG_PREFIX,
-    /^-[a-zA-Z]*o$/,
-    /^-[a-zA-Z]*o./,
-    arg => arg.slice(arg.indexOf('o') + 1),
-  )
-}
-
-const UNIQ_LONG_VALUE_PREFIX = /^--(?:skip-f(?:i(?:e(?:l(?:d(?:s)?)?)?)?)?|skip-c(?:h(?:a(?:r(?:s)?)?)?)?|check-c(?:h(?:a(?:r(?:s)?)?)?)?)$/
-
-/** Output file operand (2nd positional argument) passed to `uniq`. */
-export function uniqOutputTargets(args: readonly string[]): string[] {
-  const operands: string[] = []
-  let afterDoubleDash = false
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
-    if (!afterDoubleDash && arg.startsWith('--')) {
-      if (!arg.includes('=') && UNIQ_LONG_VALUE_PREFIX.test(arg)) i += 1
       continue
     }
-    if (!afterDoubleDash && arg.startsWith('-') && arg.length > 1) {
-      if (/[fsw]$/.test(arg)) i += 1
+    if (arg.startsWith('--output=')) {
+      const value = arg.slice('--output='.length)
+      if (value) out.push(value)
       continue
     }
-    operands.push(arg)
+    if (arg.startsWith('-') && !arg.startsWith('--') && arg.includes('o')) {
+      const index = arg.indexOf('o')
+      const value = index === arg.length - 1 ? (args[i + 1] ?? '') : arg.slice(index + 1)
+      if (value) out.push(value)
+      if (index === arg.length - 1) i += 1
+    }
   }
-  const out = operands[1] ?? ''
-  return out !== '' && out !== '-' ? [out] : []
-}
-
-/** Log output targets passed to `less`/`more` (`-o`, `-O`, `--log-f*`, `--LOG-F*`, including non-alpha short bundles like `-~o`). */
-export function lessOutputTargets(args: readonly string[]): string[] {
-  return longPrefixOrShortOutputTargets(
-    args,
-    LESS_LOG_PREFIX,
-    /^-[^-]*[oO]$/,
-    /^-[^-]*[oO]./,
-    arg => arg.slice(arg.search(/[oO]/) + 1),
-  )
+  return out
 }
 
 function xxdRevertOutput(args: readonly string[]): string | null {
@@ -1657,7 +1583,7 @@ const INTERPRETER_PRELOAD_FLAGS: Readonly<Record<string, ReadonlySet<string>>> =
   node: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import']),
   nodejs: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import']),
   ruby: new Set(['-r']),
-  perl: new Set(['-M', '-m']),
+  perl: new Set(['-M']),
 }
 const SCRIPT_SIZE_BUDGET = 64 * 1024
 
@@ -2648,40 +2574,6 @@ function buildStatementFacts(
   }
 }
 
-function stageHasDisallowedPipedInterpreter(stage: string, depth = 0): boolean {
-  if (depth > 3) return true
-  for (const body of scanNestedSubstitutions(stage).bodies) {
-    if (stageHasDisallowedPipedInterpreter(body, depth + 1)) return true
-  }
-  for (const statement of shellStatements(stage)) {
-    if (statement.some(w => path.posix.basename(w) === 'env')
-      && statement.some(w => /^-[^-]*S/.test(w) || w.startsWith('--s'))) {
-      return true
-    }
-    const wrapped = wrappedShellScript(statement) ?? evalScriptOf(statement)
-    if (wrapped !== null) {
-      if (stageHasDisallowedPipedInterpreter(wrapped, depth + 1)) return true
-      continue
-    }
-    const { head, args } = unwrapStatementHead(statement)
-    if (head === 'xargs' && plainOperands(args).some((tok) => {
-      const base = path.posix.basename(tok).toLowerCase()
-      return INTERPRETER_HEADS.has(base) || SCRIPT_SHELL_HEADS.has(base)
-    })) {
-      return true
-    }
-    if (!INTERPRETER_HEADS.has(head)) continue
-    if (head === 'python' || head === 'python3') {
-      const first = args[0] ?? ''
-      const startsWithModule = first === '-m' || first === '--module' || (first.startsWith('-m') && !first.startsWith('--') && first.length > 2)
-      const pyInfo = startsWithModule ? pythonModuleWriteInfo(args) : null
-      if (pyInfo && pyInfo.moduleName === 'json.tool' && !pyInfo.hasExplicitWriteFlag) continue
-    }
-    return true
-  }
-  return false
-}
-
 function pipelinesTouchPath(
   sanitized: string,
   normalized: string,
@@ -2705,14 +2597,10 @@ function pipelinesTouchPath(
     return head === 'xargs' || head === 'rm' || head === 'tee' || head === 'sed' || head === 'sh' || head === 'bash'
   })
   if (namesMatched && destructiveStage) return true
-  // A shell or interpreter reading its script from a pipe executes the
-  // producer's stdout as code; shells are reconstructed or fail closed
-  // (BUG-913), while interpreters (including wrapped `sh -c 'node'` and
-  // compound `{ true; node; }`) fail closed except read-only `json.tool`.
+  // A shell that reads its script from a pipe (`printf … | sh`) executes the
+  // producer's stdout as code; reconstruct it or fail closed (BUG-913).
   for (let index = 1; index < stages.length; index += 1) {
-    const stage = stages[index] ?? ''
-    if (stageHasDisallowedPipedInterpreter(stage)) return true
-    const [first] = shellStatements(stage)
+    const [first] = shellStatements(stages[index] ?? '')
     const { head } = unwrapStatementHead(first ?? [])
     if (!SCRIPT_SHELL_HEADS.has(head)) continue
     if (wrappedShellScript(first ?? []) !== null) continue
```

## 修复关联

- fix change: `write-fence-inline-interpreters-and-readonly-outputs`
- 落地路径: `packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/src/lib/shell.ts`、`packages/bizsim-pack/README.md`、`tests/hitl/bash-differential.e2e.ts`、`tests/hitl/write-fence-matrix.spec.ts`
- 同类扫描: 已核查 `presets/`、`scaffold/`、`probes/eval/cases*` 无内联解释器调用；已核查 `tests/hitl/` 无管道解释器依赖；`role-guard.ts` 通过共享 `outputTargetsOf` 自动覆盖 `panel/verdicts/*` 与 `VALIDATE.md`/`FINAL.md`；有意保留受控 `bsim` CLI 与只读 Python 模块（`json.tool`/`pydoc`/`http.server`）及 `awk` 只读谓词。
