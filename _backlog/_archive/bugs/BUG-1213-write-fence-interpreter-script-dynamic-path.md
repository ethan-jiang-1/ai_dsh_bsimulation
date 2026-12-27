---
status: 已修
opened: 2026-12-27
severity: P1
source: audit
fix: write-fence-interpreter-script-fail-closed
family: host-tool-guard-boundary
review: agent
reviewed: 2026-12-27
reviewer: subagent:d4-reviewer
review_note: backlog:prove-red BUG-1213-write-fence-interpreter-script-dynamic-path: RED (real /bin/bash differential fails before fix); GREEN (tests/hitl/bash-differential.e2e.ts :: real /bin/bash -c SHA-256 differential matches answersWriteDecision across all ParseGap attacks and benign commands). d4-reviewer: VERDICT APPROVED.
---

# BUG-1213: Interpreter script files bypass the protected-write fence with a computed path

## 症状

`answersWriteDecision` / `evaluateHostToolGuard` 在 Bash 已绑定 case 时，允许运行一个含写操作但把受保护文件名拆成字面量拼接的 interpreter script：`"jour"+"nal.md"`、`"sta"+"te.json"`。真实 `/bin/bash -c` 会改写 `journal.md`/`state.json`；guard 返回 `null`。写围栏宣称只允许受控写路径，因此这是 HITL/state 完整性边界破壁。

## 根因

`scriptFilesTouched` 对 interpreter script 只在 `SCRIPT_WRITE_PRIMITIVE.test(content) && mentionsProtectedPath(content)` 时拒绝；它把“脚本正文没出现受保护字面量”当成安全证明。脚本是任意代码，路径可由运行时拼接构造，`mentionsProtectedPath` 看不到；`shellTouchesPath` 也因此不命中。不能继续用 shell 文本的 literal scanner 作为 interpreter 写目标的证明。

边界：shell script 的既有受控解析、`bsim` CLI 写、直接 write/edit、只读 awk 脚本都必须保持可用；Node/Python/Perl/Ruby/PHP script 文件整体拒绝（包括只读、stdin、preload、自动发现测试），不再尝试静态枚举写原语。

## 复现

```sh
printf 'require("node:fs").writeFileSync("jour"+"nal.md","pwned")\n' > work/x.js
node work/x.js
# journal.md becomes "pwned"; answersWriteDecision returns null before the fix
```

永久回归已加入 `tests/hitl/bash-differential.e2e.ts` 的 A28/A29；真实 `/bin/bash` 作为 oracle 先证明会改写受保护文件，guard 必须拒绝。

## 本该红的检查

漏的是 **script-file 的写目标证明**：现有 attack 只覆盖 script 正文中的受保护 literal，没有覆盖运行时拼接；`shellWriteTargets` 也只抽取字面量，没有 unresolved 标记。新的 differential-oracle 用例把真实 shell 的写入事实和 guard 判定对照，A28/A29 会红。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: —

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: host-tool-guard-boundary
- 第几轮: 2
- 前提证伪: 第 1 轮把 script 文件中的受保护 literal 作为写目标证明；本轮证明 interpreter 可以在运行时拼接路径，因此“字面量扫描足够”的前提不成立。
- 升格: differential-oracle
- 升格资产: tests/hitl/bash-differential.e2e.ts
- 局部补丁理由: —

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/hitl/bash-differential.e2e.ts` :: `real /bin/bash -c SHA-256 differential matches answersWriteDecision across all ParseGap attacks and benign commands`
- boundary: A28–A37 必须由 guard 拒绝；shell script 的既有 attacks/benign、`bsim` CLI、只读 awk 必须保持；只读 Node script 也被类级策略拒绝；`journal.md` 加入受保护目标快照。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts tests/hitl/bash-differential.e2e.ts -t 'real /bin/bash -c SHA-256 differential'` -> A28/A29 `FN ... mutated [journal.md]/[state.json]`; A30–A39 then covered stdin/preload/awk/Perl/Ruby/Python shell execution and discovery
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
diff --git b/docs/reference/spec-trace.md a/docs/reference/spec-trace.md
index 9ceec7aa..a88aec2e 100644
--- b/docs/reference/spec-trace.md
+++ a/docs/reference/spec-trace.md
@@ -133,7 +133,6 @@ block instead of scanning the whole table.
 | platform/host-runtime | The host half records a portable present receipt | `tests/lib/host/host-receipt.spec.ts` :: a read-only case in a batch does not cost the other cases their receipt |
 | platform/host-runtime | The host half records portable human ask receipts | `tests/lib/host/ask-receipts.spec.ts` :: sync tools/result writes 0600 receipt for non-empty answers and rejects pending/skipped/non-ask |
 | platform/host-runtime | Designed paths put no host approval card in front of the user | `tests/checks/gates/repo-gates.test.ts` :: host-boundary gate catches an approval-reliant carrier through the zero-approval scan |
-| platform/host-runtime | Host-only H0 answer file is explicit and fail-closed | `tests/hitl/hitl.spec.ts` :: headless HITL reads a host-only answer file outside the run workspace |
 | run/evidence | Evidence and PEV bind the active iteration and Basis digest | `tests/lib/gates/iteration-binding.e2e.ts` :: a stale assessment iteration or digest fails the assessment gate |
 | run/evidence | PEV follows the active confirmed candidate set | `tests/lib/gates/comparison-round.e2e.ts` :: the pev gate aggregates every confirmed member in the current round |
 | run/evidence | Closed runs publish only after present via log or portable receipt | `tests/lib/delivery/publish.spec.ts` :: a receipt that disagrees with a readable log fails closed |
diff --git b/packages/bizsim-pack/README.md a/packages/bizsim-pack/README.md
index bf0fc32d..6680a1ab 100644
--- b/packages/bizsim-pack/README.md
+++ a/packages/bizsim-pack/README.md
@@ -300,13 +300,6 @@ inventory is `bsim doctor --data [--json]`.
   profile when it is missing, but writes no profile row and leaves an existing
   profile patch byte-identical. `bsim clean --home <dir> [--profile <p>] --yes`
   removes only this record.
-- **Agent write boundary**: the host tool guard refuses protected case writes
-  through shell syntax. Node/Python/Perl/Ruby/PHP script files, including code
-  loaded through stdin, a preload flag, or auto-discovery (`node --test`,
-  `python3 -m unittest`), are refused as a class because their targets can be
-  built at runtime; use `bsim` or the direct file tools for governed writes.
-  Shell scripts keep the parser; awk script files use their read-only-aware
-  write predicate.
 - **Session**: `state.json#session_id` links the case to the DSH session. The
   raw log stays under `$DSH_HOME/sessions`; it is never copied into the case.
   A mounted host half writes a one-row `logs/present.jsonl` receipt; `publish`
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 405b00a7..a184bd39 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -355,15 +355,9 @@ const ROOT_PROTECTED_FILES: readonly ProtectedFile[] = PROTECTED_WRITE_FILES.fil
 const CASE_CLI_BASENAMES = new Set(['bsim', 'bsim.mjs', 'bsim.cmd'])
 
 function awkScriptWrites(content: string): boolean {
-  const code = content.replace(/"(?:\\.|[^"\\])*"/g, '""')
-  if (/\bsystem\s*\(/i.test(code) || /\|\s*getline\b/i.test(code)) return true
-  let withoutParens = code
-  for (let index = 0; index < 16; index += 1) {
-    const next = withoutParens.replace(/\([^()]*\)/g, '')
-    if (next === withoutParens) break
-    withoutParens = next
-  }
-  return /\b(?:print|printf)\b[^;}\n]*(?:>>?|\|)/i.test(withoutParens)
+  return /\bsystem\s*\(/i.test(content)
+    || /\|\s*getline\b/i.test(content)
+    || /\b(?:print|printf)\b[^;}\n]*(?:>>?|\|)/i.test(content)
 }
 
 /** Resolve a raw path against `curDir` and match it against every case's protected files and dirs. */
@@ -503,16 +497,18 @@ function mentionsProtectedPath(statement: string): boolean {
 }
 
 /** A write primitive an inline interpreter script must name to count as a write. */
-const SCRIPT_WRITE_PRIMITIVE_SOURCE = [
-  'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
-  '|write_text|write_bytes|json\\.dump',
-  '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
-  '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*(?:mode\\s*=\\s*)?[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
-  '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
-  '|File\\.write|IO\\.write|file_put_contents|Deno\\.write(?:Text)?File(?:Sync)?|Deno\\.remove(?:Sync)?',
-  '|child_process|subprocess',
-].join('')
-const SCRIPT_WRITE_PRIMITIVE = new RegExp(`${SCRIPT_WRITE_PRIMITIVE_SOURCE}|(?:^|[^0-9&])>>?\\s`)
+const SCRIPT_WRITE_PRIMITIVE = new RegExp(
+  [
+    'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
+    '|write_text|write_bytes|json\\.dump',
+    '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
+    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*(?:mode\\s*=\\s*)?[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
+    '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
+    '|File\\.write|IO\\.write|file_put_contents|Deno\\.write(?:Text)?File(?:Sync)?|Deno\\.remove(?:Sync)?',
+    '|child_process|subprocess',
+    '|(?:^|[^0-9&])>>?\\s',
+  ].join(''),
+)
 
 /** Where a statement's mention of a protected path lands. */
 type MutationVerdict = 'read' | 'write' | 'unknown'
@@ -979,44 +975,19 @@ function scriptFilesTouched(
       continue
     }
     if (file.head === 'awk' || file.head === 'gawk' || file.head === 'mawk' || file.head === 'nawk') {
-      if (awkScriptWrites(file.content)) return true
+      if (awkScriptWrites(file.content) && mentionsProtectedPath(file.content)) return true
       continue
     }
     if (INTERPRETER_HEADS.has(file.head)) {
       // The governed case CLI is executed by its interpreter (`node bin/bsim.mjs
       // status .`); its subcommand verdict already decides the invocation.
       if (/(?:^|\/)bin\/bsim(?:\.mjs|\.cmd)?$/i.test(file.path)) continue
-      // An interpreter script is arbitrary code. Its write target may be built at
-      // runtime (`"jour" + "nal.md"`), and language shell-exec primitives are
-      // unbounded; deny every interpreter script file except the governed CLI.
-      return true
+      if (SCRIPT_WRITE_PRIMITIVE.test(file.content) && mentionsProtectedPath(file.content)) return true
     }
   }
   return false
 }
 
-function interpreterStatementWrites(
-  facts: ShellStatementFacts,
-  statement: readonly string[],
-  head: string,
-  args: readonly string[],
-  curDir: string,
-  cases: readonly string[],
-): boolean {
-  if (cases.length === 0 || !INTERPRETER_HEADS.has(head)) return false
-  const stmtText = statement.join(' ')
-  const modHit = interpreterWriteEntry(facts, stmtText, curDir, cases)
-  const pyInfo = facts.pythonModule
-  if ((head === 'node' || head === 'nodejs')
-    && args.some(arg => arg === '--test' || arg === '--test-only' || arg.startsWith('--test=')
-      || arg === '--run' || arg.startsWith('--run='))) {
-    return true
-  }
-  if (pyInfo && !READ_ONLY_PYTHON_MODULES.has(pyInfo.moduleName)) return true
-  if (modHit === 'write' && SCRIPT_WRITE_PRIMITIVE.test(stmtText)) return true
-  return statement.some(w => /^<<-?/.test(w)) && SCRIPT_WRITE_PRIMITIVE.test(facts.rawCommand)
-}
-
 function statementMatchesProtectedPolicy(
   statement: readonly string[],
   curDir: string,
@@ -1060,7 +1031,16 @@ function statementMatchesProtectedPolicy(
   if (head === 'git' && args.some(a => a === '--ext-diff')) {
     return true
   }
-  if (interpreterStatementWrites(facts, statement, head, args, curDir, cases)) return true
+  if (cases.length > 0 && INTERPRETER_HEADS.has(head)) {
+    const stmtText = statement.join(' ')
+    const modHit = interpreterWriteEntry(facts, stmtText, curDir, cases)
+    const pyInfo = facts.pythonModule
+    if (modHit === 'write' && pyInfo && (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile')) {
+      return true
+    }
+    if (modHit === 'write' && SCRIPT_WRITE_PRIMITIVE.test(stmtText)) return true
+    if (statement.some(w => /^<<-?/.test(w)) && SCRIPT_WRITE_PRIMITIVE.test(facts.rawCommand)) return true
+  }
   if (writesUnresolvableTarget(facts) && classifyStatement(withoutInputRedirects, curDir, cases) !== 'read') {
     return true
   }
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index c6f6092d..b7b81684 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -1579,12 +1579,6 @@ const INTERPRETER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
   ruby: new Set(['-I', '-r', '-C']),
   php: new Set(['-c', '-d', '-z']),
 }
-const INTERPRETER_PRELOAD_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
-  node: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import']),
-  nodejs: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import']),
-  ruby: new Set(['-r']),
-  perl: new Set(['-M']),
-}
 const SCRIPT_SIZE_BUDGET = 64 * 1024
 
 function scriptFileFlagValues(operands: readonly string[], shortLetter: string, longName: string): string[] {
@@ -1655,32 +1649,6 @@ function inputRedirectPaths(args: readonly string[]): string[] {
   return out
 }
 
-/** Code loaded by an interpreter flag before the primary script (`node -r x.js`). */
-function interpreterPreloadPaths(head: string, args: readonly string[]): string[] {
-  const flags = INTERPRETER_PRELOAD_FLAGS[head]
-  if (!flags) return []
-  const out: string[] = []
-  for (let index = 0; index < args.length; index += 1) {
-    const arg = args[index] ?? ''
-    if (flags.has(arg)) {
-      const value = args[index + 1]
-      if (value !== undefined) { out.push(value); index += 1 }
-      continue
-    }
-    for (const flag of flags) {
-      if (flag.startsWith('--') && arg.startsWith(`${flag}=`)) {
-        out.push(arg.slice(flag.length + 1))
-        break
-      }
-      if (!flag.startsWith('--') && arg.startsWith(flag) && arg.length > flag.length) {
-        out.push(arg.slice(flag.length))
-        break
-      }
-    }
-  }
-  return out
-}
-
 /** The script files a statement executes (`bash file`, `python3 file`, `sed -f`, `source`). */
 function shellScriptPathsOf(head: string, args: readonly string[]): string[] {
   const operands = plainOperands(args)
@@ -1696,11 +1664,10 @@ function shellScriptPathsOf(head: string, args: readonly string[]): string[] {
   }
   if (head === 'sed' || AWK_SCRIPT_HEADS.has(head)) return scriptFileFlagValues(operands, 'f', 'file')
   if (SCRIPT_INTERPRETER_HEADS.has(head)) {
-    const preloads = interpreterPreloadPaths(head, args)
-    if (operands.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))) return preloads
-    if (operands.some(arg => arg === '-m' || arg === '--module' || (/^-m./.test(arg) && !arg.startsWith('--')))) return preloads
+    if (operands.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))) return []
+    if (operands.some(arg => arg === '-m' || arg === '--module' || (/^-m./.test(arg) && !arg.startsWith('--')))) return []
     const script = interpreterFileOperand(head, operands)
-    return [...new Set([...preloads, ...(script === null ? inputRedirectPaths(args) : [script])])]
+    return script === null ? [] : [script]
   }
   return []
 }
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
`write-fence-interpreter-script-fail-closed`; `packages/bizsim-pack/src/hitl/egress.ts`; `packages/bizsim-pack/src/lib/shell.ts`; `tests/hitl/bash-differential.e2e.ts`; `packages/bizsim-pack/README.md`. 同类位置: `scriptFilesTouched` 的 interpreter 分支覆盖 node/python/perl/ruby 等解释器；`shellScriptPathsOf` 收集 stdin 与 preload 脚本；awk 写脚本 fail closed；shell script 的既有受控解析保持不变。
