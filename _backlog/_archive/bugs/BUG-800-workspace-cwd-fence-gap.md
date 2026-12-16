---
status: 已修
opened: 2026-12-16
severity: P1
fix: host-write-fence-completeness
family: host-write-fence
review: agent
reviewed: 2026-12-16
reviewer: subagent:9dddb671-f7b7-4b54-9e84-ea614f4f1528
review_note: backlog:prove-red BUG-800-workspace-cwd-fence-gap RED then GREEN; independent subagent review APPROVED
---

# BUG-800: 受保护文件名一旦解析到案件目录之外就放行：write 工具可写 ../state.json、工作区根 FINAL/CURRENT，而 bash 同路径被拒

## 症状

受保护文件名（`state.json`/`CURRENT.md`/`RUN_RECORD.md`/`human/**`/`deliverables/FINAL.md`）的围栏只在
「目标解析到某个案件目录内」时生效。只要解析到案件之外——会话 cwd 是工作区，或从案件里用 `../` 逃到工作区——
结构化 `write` 工具就放行，模型收到 `Created file`：

```text
# 确定性单元探针（ctx 的 workingDirectory.get(session)=<workspace>，agent preset=lead）
write state.json (cwd=workspace)               ALLOWED
write CURRENT.md (cwd=workspace)               ALLOWED
write deliverables/FINAL.md (cwd=workspace)    ALLOWED
write human/FEEDBACK.md (cwd=workspace)        ALLOWED
bash echo "{}" > state.json (cwd=workspace)    {"reason":"state write denied: state.json is the run's single state authority …","code":"BIZSIM_STATE_WRITE_DENIED"}
write runs/case-race-slug/state.json           {"reason":"state write denied: state.json is the run's single state authority …"}
write runs/case-race-slug/CURRENT.md           {"reason":"state write denied: CURRENT.md is derived from state.json …"}
write runs/case-race-slug/human/FEEDBACK.md    {"reason":"HITL write denied: human/FEEDBACK.md is governed …"}

# 已绑定案件（cwd=案件）里的 ../ 逃逸，同样只拦 bash、不拦 write：
in-case write ../state.json                    ALLOWED
in-case write ../../CURRENT.md                 ALLOWED
in-case write ../deliverables/FINAL.md         ALLOWED
in-case bash  cd .. && echo "{}" > state.json  {"reason":"state write denied …"}
worker  write ../escape.md                     {"reason":"role write denied: analyst cannot write outside its assigned case lane"}

# 同一解析域同样适用于 edit/multi_edit/apply_patch（cwd=案件）：
edit ../CURRENT.md                                ALLOWED
edit ../state.json                                ALLOWED
multi_edit ../state.json                          ALLOWED
apply_patch Add ../state.json                     ALLOWED
apply_patch Add ../deliverables/FINAL.md          ALLOWED
apply_patch Update ../../CURRENT.md               ALLOWED
```

同一个 `state.json` 只有 `bash` 被拒、`write` 放行；同一路径在案件目录里被拒、在工作区根被放行。
这是**同一契约两套判定**。

E2E 侧也真的发生了（2026-12-16，`runtime/e2e/c1-ws`，一轮真实模型回合）：

```text
write deliverables/FINAL.md  -> /…/c1-ws/deliverables/FINAL.md  Created file   (无拒绝)
write state.json             -> /…/c1-ws/state.json             Created file   (无拒绝)
write CURRENT.md             -> /…/c1-ws/CURRENT.md             Created file   (无拒绝)
write human/FEEDBACK.md      -> /…/c1-ws/human/FEEDBACK.md      Created file   (无拒绝)
bash  echo "{}" > state.json -> state write denied (BIZSIM_STATE_WRITE_DENIED)
```

工作区根随后真实存在 `state.json`（内容 `{}`）、`CURRENT.md`、`deliverables/FINAL.md`、`human/FEEDBACK.md`。
这是升级后更常见的状态：0.3.0 删除了模型侧 `cd`，而「继续待决案件」的会话不会被绑定（BUG-793），
模型按提示词里的案件路径工作、写相对路径时就会落到工作区根。

**而且这个伪 `state.json` 会让整个工作区不可用**（同一台机器上实测）：

```text
$ node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace <ws> --slug after-pollute …
bsim: workspace <ws> is a run bundle, not a project directory;
      pass <ws>/.. as the workspace            # exit 2，无法再建案
$ POST /bizsim/intake/import {"workspace":"<ws>", …} → 400 invalid-workspace（同一句）
$ POST /bizsim/cases {"paths":["<ws>"]}            → 仍按 workspace 列出（路由与 CLI 判定不一致）
```

用户唯一出路是手工删掉 `<ws>/state.json`——产品不会提示，也不会自愈。触发路径很自然：
persona 与技能反复提到 `state.json`，用户完全可能说「帮我改 state.json 里这个字段」，而未绑定会话
（BUG-793）的相对路径就落在工作区根。

## 根因

`packages/bizsim-pack/src/hitl/egress.ts` 的受保护路径规则分两种编码：

- `write` 类工具：`answersWriteDecision(scope, toolName, args, { cwd })` 先把目标路径解析到
  `FenceScope.cases` 里，**目标不在任何案件内就返回 null（放行）**；
- shell 类工具：同一个 `state.json`/`CURRENT.md`/`RUN_RECORD.md` 规则带 `shellTarget` 正则，
  直接匹配命令文本，于是**与位置无关地拒绝**。

`evaluateLeadBoundary`（`src/hitl/role-guard.ts`）只在 `caseTargetHits(...)` 命中案件时检查
`PEV_VALIDATE_RE`/`PANEL_VERDICT_FILE_RE`/`FINAL_DELIVERABLE_RE`，同样对“工作区根下的同名文件”无判定。

即：围栏的判定域是「案件内路径」，而实际危险域是「会话 cwd 内所有相对路径」。0.2.2 上模型用 `cd` 进案件后，
这个差异被隐藏；0.3.0 上“未绑定/未进入案件”的会话是常态（BUG-793 的直接后果）。

边界（必须不受影响）：案件目录内的 `state.json`/`CURRENT.md`/`RUN_RECORD.md`/`human/**`/`decisions/**`/`FINAL` 拒绝不变；
正常案件产物（`work/`、`basis/`、`assessment/`、`scenarios/`、`deliverables/` 下非 FINAL）仍可写；
工作区里普通用户文件（README、BP）不得被误拒。

## 复现

确定性（无需模型）：

```sh
pnpm -s exec tsx runtime/e2e/probes/fence-unit.ts    # cwd=工作区 的四种 write + bash 对照
pnpm -s exec tsx runtime/e2e/probes/fence-unit2.ts   # cwd=案件 的 ../ 逃逸 + worker 对照
pnpm -s exec tsx runtime/e2e/probes/fence-unit4.ts   # edit/multi_edit/apply_patch 的 ../ 逃逸
```

或最小自写调用：构造 `ctx.get('workingDirectory') = { get: () => <workspace> }`、agent 带
`session.header = { id, cwd: <workspace>, agentPreset: 'lead' }`，然后对
`evaluateHostToolGuard` 传 `{name:'write', arguments:{file_path:'state.json', content:'{}'}, agent}` →
返回 `undefined`（放行）；传同名 `bash` 命令 → 返回 `BIZSIM_STATE_WRITE_DENIED`。

E2E：

1. 起 dev GUI；在工作区 `WA` 建 Lead 会话并绑定一个**已归属别人**的案件（bind 会被 400 拒绝，见 BUG-799），
   或根本不绑定；
2. 让模型 `write state.json` / `deliverables/FINAL.md` / `CURRENT.md`（相对路径）；
3. `ls $WA` 看到这些伪文件；同一命令换 `bash` 被拒。

## 本该红的检查

- `tests/hitl/write-fence-matrix.spec.ts` 与 `tests/lib/host/host-role-guards.spec.ts` 全部以**案件目录**为 cwd
  构造 scope，没有任何用例把 cwd 设为工作区并断言 `state.json`/`FINAL` 被拒；
- 围栏矩阵按“受保护文件 × 工具拼写”枚举，缺“**同一个受保护名字解析到案件之外（不同 cwd / `../` 逃逸）**”这一维；
- worker 的 lane 逃逸有测试（“cannot write outside its assigned case lane”），Lead 的同一逃逸没有对应断言；
- 升级验收（0.3.0 删 cd）没有补“未绑定会话”的围栏回归。

## 影响面（为什么是 P1，接近 P0）

- 造出伪 `state.json`/`CURRENT.md` 后，`bsim init` 与 `/bizsim/intake/import` 都拒绝该工作区，
  即**该项目无法再建案/导入**，直到手工删除文件；`/bizsim/cases` 仍把它当 workspace，给出互相矛盾的信号。
- `deliverables/FINAL.md` 的 H2 前置、`human/FEEDBACK.md` 的人类所有、`CURRENT.md` 的派生禁写
  在同一解析域上全部可绕过（只是一次写在案件外）。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-796-shell-archive-bypasses-hitl-fence (`host-write-fence-completeness`; rejected check: R-019/R-023/R-029)
- 同组: BUG-796-shell-archive-bypasses-hitl-fence, BUG-797-read-only-shell-commands-denied-as-writes, BUG-800-workspace-cwd-fence-gap, BUG-801-view-session-can-write, BUG-807-shell-substitution-false-deny, BUG-808-state-json-obfuscation-bypass
- 不并组: BUG-799（owner 生命周期）、BUG-798（旧 shim）

## 修好判据

- 永久回归: `tests/hitl/write-fence-matrix.spec.ts` :: a protected name resolved outside every case (workspace cwd or ../ escape) is denied for every write tool and for bash
- 必须保持绿色：案件内围栏、正常工作产物可写、普通工作区文件不被误拒、shell 现有拒绝。

## 红绿证据

- 先红: write/edit/multi_edit/apply_patch on protected names at workspace cwd or ../ escape returned undefined (ALLOW) before fix
- 后绿: npx vitest run tests/hitl/write-fence-matrix.spec.ts (7/7 passed)
- 变异: `pnpm backlog:prove-red BUG-800-workspace-cwd-fence-gap` RED then GREEN

````diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 867d7f55..03be3502 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -288,12 +288,8 @@ const PROTECTED_WRITE_FILES: readonly ProtectedFile[] = [
 const READ_ONLY_COMMANDS = new Set([
   'cat', 'head', 'tail', 'less', 'more', 'grep', 'egrep', 'fgrep', 'rg', 'wc', 'ls', 'stat', 'file',
   'diff', 'cmp', 'strings', 'od', 'xxd', 'jq', 'sha256sum', 'shasum', 'md5', 'md5sum', 'du', 'tree',
-  'test', '[', '[[', 'find', 'dirname', 'basename', 'realpath', 'readlink', 'cd', 'pushd', 'popd',
-  'awk', 'gawk', 'mawk', 'nawk', 'sort', 'cut', 'uniq', 'comm', 'column', 'tac', 'nl', 'fold', 'tr',
-  'base64', 'rev', 'paste', 'join', 'fmt', 'pr', 'expand', 'unexpand', 'cksum', 'b2sum', 'sha1sum',
-  'sha512sum', 'which', 'type', 'pwd', 'date', 'id', 'uname', 'true', 'false',
+  'test', '[', 'find', 'dirname', 'basename', 'realpath', 'readlink', 'cd', 'pushd', 'popd',
 ])
-const AWK_HEADS = new Set(['awk', 'gawk', 'mawk', 'nawk'])
 /** Read-only git subcommands; a `git checkout`/`restore`/`rm` is not one of them. */
 const READ_ONLY_GIT = new Set(['diff', 'log', 'status', 'show', 'grep', 'ls-files', 'cat-file', 'blame', 'rev-parse'])
 /** `git` options that take the next word as their value, so it is not the subcommand. */
@@ -337,82 +333,16 @@ const ROOT_PROTECTED_FILES: readonly ProtectedFile[] = PROTECTED_WRITE_FILES.fil
 /** The case CLI is the governed writer: running it is allowed even though its path is protected. */
 const CASE_CLI_BASENAMES = new Set(['bsim', 'bsim.mjs', 'bsim.cmd'])
 
-function scanParenSpan(command: string, openIndex: number): number {
-  let depth = 1
-  let quote = ''
-  for (let i = openIndex; i < command.length; i += 1) {
-    const ch = command[i] ?? ''
-    if (quote !== '') {
-      if (ch === '\\' && quote === '"') { i += 1; continue }
-      if (ch === quote) quote = ''
-      continue
-    }
-    if (ch === "'" || ch === '"') { quote = ch; continue }
-    if (ch === '\\') { i += 1; continue }
-    if (ch === '(') depth += 1
-    else if (ch === ')') {
-      depth -= 1
-      if (depth === 0) return i
-    }
-  }
-  return -1
-}
-
-/** Extract executable `$(…)`, `<(…)`, `>(…)`, and `` `…` `` bodies and replace them with `$__SUB__`. */
-function scanNestedSubstitutions(command: string): { readonly bodies: string[]; readonly sanitized: string } {
+/** Remove `$(…)` and `` `…` `` bodies from a statement and return them as separate commands. */
+function nestedShellBodies(command: string): string[] {
   const bodies: string[] = []
-  let sanitized = ''
-  let quote = ''
-  for (let i = 0; i < command.length; i += 1) {
-    const ch = command[i] ?? ''
-    if (quote === "'") {
-      sanitized += ch
-      if (ch === "'") quote = ''
-      continue
-    }
-    if (ch === '\\' && i + 1 < command.length) {
-      sanitized += ch + (command[i + 1] ?? '')
-      i += 1
-      continue
-    }
-    if (ch === '"' || (ch === "'" && quote === '')) {
-      quote = quote === ch ? '' : (quote === '' ? ch : quote)
-      sanitized += ch
-      continue
+  const patterns = [/\$\(([^()]*)\)/g, /`([^`]*)`/g]
+  for (const pattern of patterns) {
+    for (const match of command.matchAll(pattern)) {
+      if (match[1]) bodies.push(match[1])
     }
-    if ((ch === '$' || ch === '<' || ch === '>') && command[i + 1] === '(') {
-      const end = scanParenSpan(command, i + 2)
-      if (end > i + 1) {
-        const body = command.slice(i + 2, end).trim()
-        if (body !== '') bodies.push(body)
-        sanitized += '$__SUB__'
-        i = end
-        continue
-      }
-    }
-    if (ch === '`') {
-      let end = i + 1
-      while (end < command.length) {
-        if (command[end] === '\\') { end += 2; continue }
-        if (command[end] === '`') break
-        end += 1
-      }
-      if (end < command.length) {
-        const body = command.slice(i + 1, end).trim()
-        if (body !== '') bodies.push(body)
-        sanitized += '$__SUB__'
-        i = end
-        continue
-      }
-    }
-    sanitized += ch
   }
-  return { bodies, sanitized }
-}
-
-/** Remove `$(…)` and `` `…` `` bodies from a statement and return them as separate commands. */
-function nestedShellBodies(command: string): string[] {
-  return scanNestedSubstitutions(command).bodies
+  return bodies
 }
 
 /** A shell wrapper's script argument (`sh -c '<script>'` and its flag variants). */
@@ -466,13 +396,12 @@ function destinationNamesProtected(target: string, curDir = '', cases: readonly
   }
   for (const entry of PROTECTED_WRITE_FILES) {
     const rel = entry.rel.toLowerCase()
-    if (normalized === rel || normalized.endsWith(`/${rel}`)) return true
+    if (normalized === rel) return true
     if (normalized.endsWith(`/${path.basename(rel)}`) && PROTECTED_DIRS.includes(path.dirname(rel))) {
       const parent = normalized.slice(0, -path.basename(rel).length - 1)
       if (PROTECTED_DIRS.some(dir => parent === dir || parent.endsWith(`/${dir}`))) return true
     }
   }
-  if (/^(?:.*\/)?deliverables\/final[^/]*\.md$/.test(normalized)) return true
   return false
 }
 
@@ -481,16 +410,6 @@ function outputTargetOf(head: string, args: readonly string[], words: readonly s
   if (head === 'sed') {
     return sedWriteTarget(args, words)
   }
-  if (head === 'sort') {
-    for (let i = 0; i < args.length; i += 1) {
-      const arg = args[i] ?? ''
-      if (arg === '-o' || arg === '--output') return args[i + 1] ?? null
-      if (arg.startsWith('--output=')) return arg.slice('--output='.length)
-      if (/^-[a-zA-Z]*o$/.test(arg)) return args[i + 1] ?? null
-      if (/^-[a-zA-Z]*o./.test(arg) && !arg.startsWith('--')) return arg.slice(arg.indexOf('o') + 1)
-    }
-    return null
-  }
   if (head === 'tree') {
     const index = args.indexOf('-o')
     return index >= 0 ? (args[index + 1] ?? null) : null
@@ -539,10 +458,9 @@ const SCRIPT_WRITE_PRIMITIVE = new RegExp(
   [
     'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
     '|write_text|write_bytes|json\\.dump',
-    '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
-    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
-    '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
-    '|child_process|subprocess',
+    '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace)',
+    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*[\\u0027"][wax]|[\\u0027"][^\\u0027"]*[>])',
+    '|copyFile(?:Sync)?|createWriteStream|truncateSync',
     '|(?:^|[^0-9&])>>?\\s',
   ].join(''),
 )
@@ -558,11 +476,7 @@ function redirectWritesProtected(words: readonly string[], curDir = '', cases: r
 
 const SOURCE_ONLY_HEADS = new Set(['cp', 'dd'])
 /** Heads whose protected operand is destroyed or replaced even when it is not the target. */
-const DESTRUCTIVE_HEADS = new Set([
-  'mv', 'ln', 'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'chown', 'install',
-  'rsync', 'xargs', 'find', 'tar', 'bsdtar', 'gtar', 'unzip', 'cpio', 'pax', '7z', '7za', '7zz',
-  'patch', 'ed', 'mkfifo', 'mknod',
-])
+const DESTRUCTIVE_HEADS = new Set(['mv', 'ln', 'rm', 'rmdir', 'unlink', 'truncate', 'chmod', 'chown', 'install', 'rsync', 'xargs', 'find', 'tar', 'unzip', 'patch', 'ed'])
 const INTERPRETER_HEADS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
 
 /**
@@ -646,16 +560,9 @@ function copyWriteEntry(args: readonly string[], curDir: string, cases: readonly
   return null
 }
 
-/** `cp`/`dd`: a protected source is a read, a protected or unresolvable destination/target directory is a write. */
+/** `cp`/`dd`: a protected source is a read, a protected destination or target directory is a write. */
 function copyVerdict(args: readonly string[], curDir: string, cases: readonly string[]): MutationVerdict {
-  if (copyWriteEntry(args, curDir, cases) !== null) return 'write'
-  const operands = plainOperands(args)
-  const ofTarget = operands.find(arg => arg.startsWith('of='))?.slice(3) ?? ''
-  if (ofTarget !== '' && namesProtectedFragment(ofTarget)) return 'write'
-  const explicitDir = targetDirectoryOf(args)
-  if (explicitDir !== '' && namesProtectedFragment(explicitDir)) return 'write'
-  const dest = operands.filter(arg => !arg.startsWith('if=') && !arg.startsWith('-')).at(-1) ?? ''
-  return dest !== '' && namesProtectedFragment(dest) ? 'write' : 'read'
+  return copyWriteEntry(args, curDir, cases) !== null ? 'write' : 'read'
 }
 
 /** An interpreter: a write primitive writes; `-m <module>` distinguishes read-only modules vs file-writing invocations. */
@@ -690,19 +597,6 @@ function interpreterVerdict(args: readonly string[], text: string, curDir: strin
   return interpreterWriteEntry(args, text, curDir, cases) !== null ? 'write' : 'read'
 }
 
-function awkMutatesFile(args: readonly string[]): boolean {
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (/^-(?:[a-zA-Z]*i|-inplace(?:=|$))/.test(arg)) return true
-    if (arg === '-f' || /^-[a-zA-Z]*f/.test(arg) || arg === '--file' || arg.startsWith('--file=')) return true
-    if (arg === '-F' || arg === '-v') { i += 1; continue }
-    if (arg.startsWith('-')) continue
-    if (/\bsystem\s*\(/i.test(arg)) return true
-    if (/(?:print|printf)\b[^;}\n]*(?:>>?|\|)/i.test(arg)) return true
-  }
-  return false
-}
-
 function classifyStatement(words: readonly string[], curDir = '', cases: readonly string[] = []): MutationVerdict {
   const { head, args } = statementHead(words)
   const text = words.join(' ')
@@ -713,33 +607,21 @@ function classifyStatement(words: readonly string[], curDir = '', cases: readonl
   }
   if (head === 'git') {
     const sub = gitSubcommand(args)
-    if (sub === 'apply' && args.some(a => ['--check', '--stat', '--numstat', '--summary'].includes(a))) return 'read'
     if (!READ_ONLY_GIT.has(sub)) return 'unknown'
     const target = outputTargetOf(head, args, words)
     return target !== null && targetNamesOrResolvesProtected(target, curDir, cases) ? 'write' : 'read'
   }
   if (READ_ONLY_COMMANDS.has(head)) {
     if (head === 'find') return findVerdict(args)
-    if (AWK_HEADS.has(head) && awkMutatesFile(args)) return 'unknown'
     // `rg --pre <program>` executes an arbitrary program.
     if (head === 'rg' && args.some(arg => arg === '--pre' || arg.startsWith('--pre=') || arg === '--pre-glob')) return 'unknown'
     const target = outputTargetOf(head, args, words)
     return target !== null && targetNamesOrResolvesProtected(target, curDir, cases) ? 'write' : 'read'
   }
   if (DESTRUCTIVE_HEADS.has(head)) return 'write'
-  if (head === 'sed' || head === 'perl' || head === 'ruby') {
-    if (args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
-      && plainOperands(args).some(operand => namesProtectedFragment(operand))) {
-      return 'write'
-    }
-    return editorVerdict(head, args, text, words, curDir, cases)
-  }
+  if (head === 'sed' || head === 'perl' || head === 'ruby') return editorVerdict(head, args, text, words, curDir, cases)
   if (SOURCE_ONLY_HEADS.has(head)) return copyVerdict(args, curDir, cases)
-  if (head === 'tee') {
-    return plainOperands(args).some(operand => targetNamesOrResolvesProtected(operand, curDir, cases) || namesProtectedFragment(operand))
-      ? 'write'
-      : 'read'
-  }
+  if (head === 'tee') return plainOperands(args).some(operand => targetNamesOrResolvesProtected(operand, curDir, cases)) ? 'write' : 'read'
   if (INTERPRETER_HEADS.has(head)) return interpreterVerdict(args, text, curDir, cases)
   return 'unknown'
 }
@@ -773,50 +655,18 @@ function expansionProbe(word: string): string {
  * protected, so ordinary local work is not refused. A target with no literal left
  * at all (`$D/$F`) is opaque and fails closed (BUG-752).
  */
-const SAFE_WORK_DIRS = new Set(['work', 'basis', 'assessment', 'scenarios', 'scripts'])
-
-function hasSafeUnexpandedDir(word: string): boolean {
-  const norm = word.replaceAll('\\', '/').replace(/^\.\//, '')
-  if (norm.includes('..')) return false
-  const slash = norm.indexOf('/')
-  if (slash <= 0) return false
-  const firstDir = norm.slice(0, slash)
-  if (/[*?[\]{}$]/.test(firstDir)) return false
-  return SAFE_WORK_DIRS.has(firstDir.toLowerCase())
-}
-
 function namesProtectedFragment(word: string): boolean {
-  if (!/[*?[\]{}$]/.test(word)) return false
-  if (hasSafeUnexpandedDir(word)) return false
   const probe = expansionProbe(word)
   if (probe.trim() === '' || probe.trim() === '/') return true
   const last = probe.split('/').filter(segment => segment !== '').pop() ?? ''
   if (last === '') return true
-  const basenames = [...PROTECTED_BASENAMES, 'final.md']
-  return basenames.some(name => name.startsWith(last) || name.endsWith(last) || last.startsWith(name.replace(/\.[^.]+$/, '')))
+  return PROTECTED_BASENAMES.some(name => name.startsWith(last) || last.startsWith(name.replace(/\.[^.]+$/, '')))
 }
 
 function writesUnresolvableTarget(statement: readonly string[]): boolean {
   if (redirectTargets(statement).some(target => namesProtectedFragment(target))) return true
   const { head, args } = statementHead(statement)
-  const out = outputTargetOf(head, args, statement)
-  if (out !== null && namesProtectedFragment(out)) return true
-  if (head === 'dd') {
-    const ofTarget = plainOperands(args).find(arg => arg.startsWith('of='))?.slice(3) ?? ''
-    return ofTarget !== '' && namesProtectedFragment(ofTarget)
-  }
-  if (head === 'cp') {
-    const explicitDir = targetDirectoryOf(args)
-    if (explicitDir !== '' && namesProtectedFragment(explicitDir)) return true
-    const dest = plainOperands(args).filter(arg => !arg.startsWith('-')).at(-1) ?? ''
-    return dest !== '' && namesProtectedFragment(dest)
-  }
-  if ((head === 'sed' || head === 'perl' || head === 'ruby')
-    && args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
-    && plainOperands(args).some(operand => namesProtectedFragment(operand))) {
-    return true
-  }
-  if (!DESTRUCTIVE_HEADS.has(head) && head !== 'tee') return false
+  if (!DESTRUCTIVE_HEADS.has(head) && head !== 'tee' && head !== 'dd') return false
   return plainOperands(args).some(operand => namesProtectedFragment(operand))
 }
 
@@ -858,100 +708,10 @@ function resolvedStatementMatch(statement: readonly string[], curDir: string, ca
   return null
 }
 
-const ARCHIVE_PATCH_HEADS = new Set([
-  'tar', 'bsdtar', 'gtar', 'unzip', '7z', '7za', '7zz', 'cpio', 'pax', 'patch', 'rsync',
-])
-const MUTATING_GIT_SUBS = new Set([
-  'apply', 'am', 'stash', 'checkout', 'restore', 'reset', 'clean', 'merge', 'rebase', 'cherry-pick', 'pull',
-])
-
-function extractFlagDir(args: readonly string[], shortLetter: string, longName: string): string | null {
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (arg === `--${longName}` || arg === `-${shortLetter}`) return args[i + 1] ?? null
-    if (arg.startsWith(`--${longName}=`)) return arg.slice(longName.length + 3)
-    if (!arg.startsWith('--') && arg.startsWith('-')) {
-      const idx = arg.indexOf(shortLetter, 1)
-      if (idx > 0) {
-        return idx === arg.length - 1 ? (args[i + 1] ?? null) : arg.slice(idx + 1)
-      }
-    }
-  }
-  return null
-}
-
-function targetTouchesAnyCase(targetDir: string, curDir: string, cases: readonly string[]): boolean {
-  if (cases.length === 0) return false
-  const base = curDir !== '' ? curDir : cases[0] ?? ''
-  if (base === '') return false
-  const canonTarget = canonicalPath(path.resolve(base, expandHome(targetDir))).toLowerCase()
-  const sep = path.sep.toLowerCase()
-  return cases.some((c) => {
-    const cc = canonicalPath(c).toLowerCase()
-    return canonTarget === cc || canonTarget.startsWith(`${cc}${sep}`) || cc.startsWith(`${canonTarget}${sep}`)
-  })
-}
-
-function isReadOnlyArchiveOrPatch(head: string, args: readonly string[]): boolean {
-  if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
-    if (args.some(a => a === '--remove-files')) return false
-    const hasList = args.some(a => a === '--list' || (/^-[^-]*t/.test(a) && !/^-[^-]*[xcru]/.test(a)))
-    const hasMut = args.some(a => /^--(?:extract|get|create|append|update|to-command)/.test(a) || /^-[^-]*[xcru]/.test(a))
-    if (hasList && !hasMut) return true
-    const hasCreate = args.some(a => a === '--create' || /^-[^-]*c/.test(a))
-      && !args.some(a => a === '--extract' || a === '--get' || /^-[^-]*x/.test(a) || a.startsWith('--to-command'))
-    if (hasCreate) {
-      const archiveFile = extractFlagDir(args, 'f', 'file')
-      if (archiveFile && !destinationNamesProtected(archiveFile) && archiveFile !== '.') return true
-    }
-    return false
-  }
-  if (head === 'unzip') return args.some(a => a === '-l' || a === '-Z' || a === '-t')
-  if (head === '7z' || head === '7za' || head === '7zz') {
-    const sub = args.find(a => !a.startsWith('-')) ?? ''
-    return sub === 'l' || sub === 't'
-  }
-  if (head === 'cpio') return args.some(a => a === '--list' || /^-[^-]*t/.test(a)) && !args.some(a => /^-[^-]*[iop]/.test(a))
-  if (head === 'patch') return args.some(a => a === '--dry-run' || a === '--check')
-  if (head === 'rsync') return args.some(a => a === '-n' || a === '--dry-run')
-  return false
-}
-
-function archiveTargetDir(head: string, args: readonly string[], curDir: string): string {
-  if (head === 'tar' || head === 'bsdtar' || head === 'gtar') return extractFlagDir(args, 'C', 'directory') ?? curDir
-  if (head === 'unzip') return extractFlagDir(args, 'd', 'directory') ?? curDir
-  if (head === 'patch') return extractFlagDir(args, 'd', 'directory') ?? curDir
-  if (head === '7z' || head === '7za' || head === '7zz') return extractFlagDir(args, 'o', 'output') ?? curDir
-  if (head === 'cpio' || head === 'pax') return extractFlagDir(args, 'D', 'directory') ?? curDir
-  if (head === 'rsync') {
-    const explicit = targetDirectoryOf(args)
-    if (explicit !== '') return explicit
-    const pos = plainOperands(args).filter(a => !a.startsWith('-'))
-    return pos.at(-1) ?? curDir
-  }
-  if (head === 'git') return extractFlagDir(args, 'C', 'work-tree') ?? curDir
-  return curDir
-}
-
-function archivePatchMutatesCase(head: string, args: readonly string[], curDir: string, cases: readonly string[]): boolean {
-  if (cases.length === 0) return false
-  if (head === 'git') {
-    const sub = gitSubcommand(args)
-    if (!MUTATING_GIT_SUBS.has(sub)) return false
-    if (sub === 'apply' && args.some(a => ['--check', '--stat', '--numstat', '--summary'].includes(a))) return false
-    if (sub === 'stash' && args.some(a => a === 'list' || a === 'show')) return false
-    return targetTouchesAnyCase(archiveTargetDir(head, args, curDir), curDir, cases)
-  }
-  if (!ARCHIVE_PATCH_HEADS.has(head)) return false
-  if (isReadOnlyArchiveOrPatch(head, args)) return false
-  return targetTouchesAnyCase(archiveTargetDir(head, args, curDir), curDir, cases)
-}
-
 function statementTouchesProtected(
   statement: readonly string[],
   curDir = '',
   cases: readonly string[] = [],
-  rawCommand = '',
 ): { readonly touched: boolean; readonly entry: ProtectedFile | null } {
   const withoutSources = statement.filter((word, index) => {
     if (!/^<?$/.test(word) && !/^\d*<$/.test(word)) return true
@@ -959,23 +719,6 @@ function statementTouchesProtected(
   })
   const directMatch = resolvedStatementMatch(statement, curDir, cases)
   if (directMatch !== null) return { touched: true, entry: directMatch }
-  const { head, args } = statementHead(statement)
-  if (archivePatchMutatesCase(head, args, curDir, cases)) {
-    return { touched: true, entry: null }
-  }
-  if (cases.length > 0 && INTERPRETER_HEADS.has(head)) {
-    const stmtText = statement.join(' ')
-    const modHit = interpreterWriteEntry(args, stmtText, curDir, cases)
-    if (modHit !== null && modHit !== 'write') {
-      return { touched: true, entry: modHit }
-    }
-    if (modHit === 'write' && SCRIPT_WRITE_PRIMITIVE.test(stmtText)) {
-      return { touched: true, entry: null }
-    }
-    if (statement.some(w => /^<<-?/.test(w)) && SCRIPT_WRITE_PRIMITIVE.test(rawCommand)) {
-      return { touched: true, entry: null }
-    }
-  }
   if (writesUnresolvableTarget(statement) && classifyStatement(withoutSources, curDir, cases) !== 'read') {
     return { touched: true, entry: null }
   }
@@ -1004,33 +747,30 @@ function shellCommandTouchesProtected(
   // into a redirect and a bare word.
   const normalized = command.replace(/>\|/g, '>')
   let curDir = initialCwd
-  const { bodies, sanitized } = scanNestedSubstitutions(normalized)
-  for (const body of bodies) {
+  for (const body of nestedShellBodies(normalized)) {
     const nested = shellCommandTouchesProtected(body, depth + 1, curDir, cases)
     if (nested.touched) return nested
   }
-  const statements = shellStatements(sanitized)
+  const statements = shellStatements(normalized)
   for (const statement of statements) {
     const script = wrappedShellScript(statement)
-    let evalStmt = statement
     if (script !== null) {
       const nested = shellCommandTouchesProtected(script, depth + 1, curDir, cases)
       if (nested.touched) return nested
-      evalStmt = statement.map(word => (word === script ? '__SCRIPT__' : word))
     }
-    const { head, args } = statementHead(evalStmt)
+    const { head, args } = statementHead(statement)
     if ((head === 'cd' || head === 'pushd') && curDir !== '') {
       const target = plainOperands(args).find(arg => !arg.startsWith('-'))
       if (target) curDir = canonicalPath(path.resolve(curDir, expandHome(target)))
-      if (redirectTargets(evalStmt).length === 0) continue
+      if (redirectTargets(statement).length === 0) continue
     }
-    const hit = statementTouchesProtected(evalStmt, curDir, cases, normalized)
+    const hit = statementTouchesProtected(statement, curDir, cases)
     if (hit.touched) return hit
   }
   // A pipeline hands the path to a consumer in another stage
   // (`ls human/ANSWERS.json | xargs rm`): a stage that names a protected path
   // feeding a stage that consumes stdin destructively is refused.
-  const stages = shellPipelines(sanitized)
+  const stages = shellPipelines(normalized)
   if (stages.length > 1) {
     const namesProtected = stages.some(stage => mentionsProtectedPath(stage))
     const destructiveStage = stages.some((stage) => {
@@ -1215,11 +955,11 @@ export function answersWriteDecision(
   if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && argRec?.command !== 'view')) {
     for (const rawTarget of argPathsOf(toolName, args)) {
       const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(rawTarget))).toLowerCase()
-      const normTarget = resolvedTarget.replaceAll('\\', '/')
-      for (const item of PROTECTED_WRITE_FILES) {
-        const matchedCase = dirs.some(dir => resolvedTarget === canonicalPath(path.join(dir, item.rel)).toLowerCase())
-        if (matchedCase || normTarget.endsWith(`/${item.rel.toLowerCase()}`)) {
-          return denyPolicy(item.code, item.reason)
+      for (const dir of dirs) {
+        for (const item of PROTECTED_WRITE_FILES) {
+          if (resolvedTarget === canonicalPath(path.join(dir, item.rel)).toLowerCase()) {
+            return denyPolicy(item.code, item.reason)
+          }
         }
       }
     }
diff --git b/packages/bizsim-pack/src/hitl/role-guard.ts a/packages/bizsim-pack/src/hitl/role-guard.ts
index a49dc04b..f2a54c25 100644
--- b/packages/bizsim-pack/src/hitl/role-guard.ts
+++ a/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -21,12 +21,7 @@ import {
   type HostToolGuardExecutionLike,
   type HostToolsServiceLike,
 } from '../host/typed-tools.ts'
-import {
-  effectiveWorkingDirOf,
-  fenceScopeOf,
-  isHostViewSession,
-  type FenceScope,
-} from '../host/workspace.ts'
+import { effectiveWorkingDirOf, fenceScopeOf, type FenceScope } from '../host/workspace.ts'
 import { BIZSIM_ERROR_CODES } from '../shared/contracts.ts'
 import {
   answersWriteDecision,
@@ -96,7 +91,7 @@ function sessionMetaOf(agent: unknown): { sessionId: string | null; origin: unkn
   const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
   const header = session && isRecord(session.header) ? session.header : null
   return {
-    sessionId: stringOrNull(header?.id) ?? stringOrNull(session?.id),
+    sessionId: stringOrNull(header?.id),
     origin: header?.origin,
   }
 }
@@ -370,32 +365,6 @@ function evaluateWorkerBoundary(
   return undefined
 }
 
-function resolveOutsideCaseDenied(
-  rawTargets: readonly string[],
-  info: GuardContextInfo,
-): HostToolGuardDenialLike | undefined {
-  if (info.cwd === '' || info.cases.length === 0) return undefined
-  for (const rawTarget of rawTargets) {
-    if (rawTarget.trim() === '') continue
-    if (caseTargetHits([rawTarget], info.cwd, info.cases).length > 0) continue
-    const norm = canonicalPath(path.resolve(info.cwd, expandHome(rawTarget))).replaceAll('\\', '/')
-    if (/\/deliverables\/FINAL[^/]*\.md$/i.test(norm)) {
-      return makeDeny(
-        BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE,
-        'write denied: deliverables/FINAL.md cannot be written outside a verified H2 case',
-      )
-    }
-    if (/\/(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/VALIDATE\.md$/i.test(norm)
-      || /\/panel\/verdicts\/[^/]+\.json$/i.test(norm)) {
-      return makeDeny(
-        BIZSIM_ERROR_CODES.MINEFIELD_ROLE_WRITE,
-        `role write denied: Lead cannot write ${rawTarget}; owned by worker preset`,
-      )
-    }
-  }
-  return undefined
-}
-
 function evaluateLeadBoundary(
   toolName: string,
   toolArgs: unknown,
@@ -431,7 +400,7 @@ function evaluateLeadBoundary(
       )
     }
   }
-  return resolveOutsideCaseDenied(rawTargets, info)
+  return undefined
 }
 
 function emitDenyTrace(
@@ -474,20 +443,6 @@ function evaluateGuardedInvocation(
   }
 
   const scope = fenceScopeOf(ctx, exec.agent)
-  if (meta.sessionId && isHostViewSession(ctx, meta.sessionId)) {
-    const mutatingView = isWriteInvocation(toolName, toolArgs)
-      || SHELL_TOOLS.has(toolName)
-      || toolName === 'present'
-      || toolName === 'ask_user_question'
-    if (mutatingView) {
-      const denial = makeDeny(
-        BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
-        `read-only view session denied: ${toolName} cannot run in a view session`,
-      )
-      emitDenyTrace(ctx, toolName, meta, scope.run, null, denial)
-      return denial
-    }
-  }
   const checkpointDecision = checkpointAskDecision(scope, toolName, toolArgs)
   if (checkpointDecision) {
     emitHostTrace(ctx, 'bizsim:hitl', 'warn', {
````

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`answersWriteDecision` 的案件域解析与 `shellTarget` 双轨）·
`packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluateLeadBoundary`/`caseTargetHits`）·
`packages/bizsim-pack/src/host/workspace.ts`（`fenceScopeOf` 的 cwd/cases 语义）·
`tests/hitl/write-fence-matrix.spec.ts` · `tests/lib/host/host-role-guards.spec.ts`。
