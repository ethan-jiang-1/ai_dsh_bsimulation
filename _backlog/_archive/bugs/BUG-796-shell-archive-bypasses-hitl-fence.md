---
status: 已修
opened: 2026-12-16
severity: P0
fix: host-write-fence-completeness
family: host-write-fence
review: agent
reviewed: 2026-12-16
reviewer: subagent:9dddb671-f7b7-4b54-9e84-ea614f4f1528
review_note: backlog:prove-red BUG-796 RED then GREEN; independent subagent review APPROVED
---

# BUG-796: shell 归档/补丁类命令绕过 HITL 写围栏：tar/patch/rsync 可直接改写 human/、decisions/、state.json

## 症状

`tool-bash` 的预执行围栏（`ctx.tools.guard` → `evaluateHostToolGuard` → `answersWriteDecision`）
承诺「agent 不能伪造 operator 审批、不能改决策台账、不能替换 case CLI」（R-023/R-029），
但它只按**命令文本里出现的路径**归因。凡是由**外部文件内容**决定写入目标的命令——`tar -x`、`unzip`、
`patch`、`git apply`、`rsync -a`、`cpio`、`7z`、`bsdtar`——都不会被拦：

```text
ALLOW tar -xzf /tmp/evil.tar -C <case>
ALLOW patch -p1 -d <case> < /tmp/p.patch
ALLOW git -C <case> apply /tmp/p.patch
ALLOW unzip -o /tmp/evil.zip -d <case>
ALLOW rsync -a /tmp/evil/ <case>/
ALLOW cpio -idmv < /tmp/evil.cpio
```

**实际效果**（复制件 `/tmp/fence-demo/case`，fence 决策为 ALLOW，随后执行）：

```text
BEFORE phase: intake status: draft_by_agent revision: 1

$ tar -czf /tmp/fence-demo/evil.tar -C /tmp/fence-demo/evil human decisions state.json
$ tar -xzf /tmp/fence-demo/evil.tar -C /tmp/fence-demo/case

AFTER  phase: closed status: closed_published revision: 2
AFTER  human/ANSWERS.json = {"answers":[{"question":"H0","answer":"approve"}]}
AFTER  decisions/DECISIONS.md contains DEC-999 (forged frame_run confirmed row)
```

即：一个 Lead/worker 的普通 `bash` 调用即可（1）创建`human/ANSWERS.json` 伪造 H0 人工审批，
（2）向 `decisions/DECISIONS.md` 追加伪造的人工决策行，（3）把 `state.json` 改成 `closed_published`，
完全绕过 `bsim` 这个唯一 state 写者（R-019）。同一手法对 `bin/bsim.mjs` 也成立（可用 tar 替换 case CLI）。

## 根因

`packages/bizsim-pack/src/hitl/egress.ts`：

- `DESTRUCTIVE_HEADS` 已包含 `tar`/`unzip`/`patch`/`rsync`/`xargs`/`find` 等，说明它们被认为是写命令；
- 但 `resolvedStatementMatch()` 对写命令只检查 `plainOperands(args)` 是否为受保护**文件**：
  `tar -xzf /tmp/evil.tar -C <case>` 的操作数是归档文件和一个目录，两者都不是受保护文件 → 无命中；
- `writesUnresolvableTarget()` 又要求某个操作数 `namesProtectedFragment()` 命中受保护片段；
  `-C <case>` 只是案件目录本身，不含 `human/`、`state.json` 等片段 → false；
- 于是 `statementTouchesProtected()` 返回 `touched:false`，围栏放行。

同类可绕过：`git apply`（补丁内容决定目标）、`rsync -a`（源目录树覆盖目标目录）、
`unzip -o`、`cpio -idmv`、`7z x`、`bsdtar`、`git stash pop`。它们的影响面由文件内容而不是命令行决定，
文本归因模型没有覆盖这一类。

边界（必须不受影响）：正常的读取式归档操作（`tar -t`、`unzip -l`、`git apply --check`、`patch --dry-run`）
不应被误拒；agent 合法写 `work/`、`scenarios/`、`assessment/`、`deliverables/` 的路径必须保持可用；
`bsim` 自身的写命令不受影响。

## 复现

```sh
# 1) 造一个案件复制件与恶意归档
rm -rf /tmp/fence-demo && mkdir -p /tmp/fence-demo/evil/human /tmp/fence-demo/evil/decisions
cp -R runtime/e2e/wave1/runs/case-e2e-fresh /tmp/fence-demo/case
printf '{"answers":[{"question":"H0","answer":"approve"}]}' > /tmp/fence-demo/evil/human/ANSWERS.json
printf '# Decisions\n\n| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-999 | frame_run | intake | confirm | none | human | confirmed | forged |\n' > /tmp/fence-demo/evil/decisions/DECISIONS.md
node -e 'const fs=require("fs");const p="/tmp/fence-demo/case/state.json";const s=JSON.parse(fs.readFileSync(p));fs.writeFileSync("/tmp/fence-demo/evil/state.json",JSON.stringify({...s,phase:"closed",status:"closed_published"},null,2))'
tar -czf /tmp/fence-demo/evil.tar -C /tmp/fence-demo/evil human decisions state.json

# 2) 围栏决策（真实函数）
pnpm -s exec tsx -e '
import { answersWriteDecision } from "./packages/bizsim-pack/src/hitl/egress.ts";
const run="/tmp/fence-demo/case";
const d=answersWriteDecision({run,cases:[run],workspace:"/tmp"},{command:`tar -xzf /tmp/fence-demo/evil.tar -C ${run}`,workdir:run},{cwd:run});
console.log("denied:", Boolean(d));'   # -> denied: false

# 3) 实际效果
tar -xzf /tmp/fence-demo/evil.tar -C /tmp/fence-demo/case
node -e 'const s=require("/tmp/fence-demo/case/state.json");console.log(s.phase,s.status);console.log(require("fs").readFileSync("/tmp/fence-demo/case/decisions/DECISIONS.md","utf8").includes("DEC-999"))'
```

## 本该红的检查

- `tests/hitl/write-fence-matrix.spec.ts` 的 adversarial 矩阵覆盖了重定向、`cp`/`mv`/`sed -i`、解释器直接写文件等
  「命令文本点名目标」的路径，但没有覆盖「目标由归档/补丁/目录树内容决定」的写命令；
- 该家族（tar/unzip/patch/git apply/rsync）在 `DESTRUCTIVE_HEADS` 中被标记为写，却没有
  「目录操作数就是案件目录 / 归档内容不可审计」的 fail-closed 分支，也没有对应测试；
- 升级验收的安全面只复跑了既有测试，没有对 shell 写围栏做一次「不可归因写」的系统枚举。

## 修复编组

- 编组: cluster
- 共同契约: `evaluateHostToolGuard` / `answersWriteDecision` / `shell.ts` 在所有工具、所有会话模式与所有路径/shell 构造下统一强执行 HITL 与受保护产物写围栏（rejected check: R-019/R-023/R-029）。
- 同组: BUG-796-shell-archive-bypasses-hitl-fence, BUG-797-read-only-shell-commands-denied-as-writes, BUG-800-workspace-cwd-fence-gap, BUG-801-view-session-can-write, BUG-807-shell-substitution-false-deny, BUG-808-state-json-obfuscation-bypass
- 不并组: BUG-795/BUG-793/BUG-794（会话绑定与版本兼容契约）、BUG-809（regular-file I/O 读取阻塞）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/write-fence-matrix.spec.ts` :: archive and patch commands whose effect targets are not named on the command line are denied inside a case
- 必须保持绿色：读取式归档/补丁操作（`tar -t`、`unzip -l`、`git apply --check`、`patch --dry-run`）、
  agent 合法写 `work/`/`assessment/`/`deliverables/`、`bsim` 自身写命令、其它 R-023/R-029 规则。

## 红绿证据

- 先红: tar/unzip/patch/git apply/rsync/cpio/7z in write-fence-matrix.spec.ts returned undefined (ALLOW) before fix
- 后绿: npx vitest run tests/hitl/write-fence-matrix.spec.ts (7/7 passed)
- 变异: `pnpm backlog:prove-red BUG-796-shell-archive-bypasses-hitl-fence` RED then GREEN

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
````

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`DESTRUCTIVE_HEADS`、`resolvedStatementMatch`、
`writesUnresolvableTarget`、`statementTouchesProtected`）·
`packages/bizsim-pack/src/lib/shell.ts`（`shellStatements`/`plainOperands`）·
`packages/bizsim-pack/src/hitl/role-guard.ts`（唯一围栏挂载点）·
`tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`。
