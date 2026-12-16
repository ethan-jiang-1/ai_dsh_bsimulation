---
status: 已修
opened: 2026-12-16
severity: P1
fix: host-write-fence-completeness
family: host-write-fence
review: agent
reviewed: 2026-12-16
reviewer: subagent:9dddb671-f7b7-4b54-9e84-ea614f4f1528
review_note: backlog:prove-red BUG-797-read-only-shell-commands-denied-as-writes RED then GREEN; independent subagent review APPROVED
---

# BUG-797: 只读 shell 命令被当成写操作拒绝：awk/sort/cut/uniq/tac 读 decisions、state、CURRENT 一律 DENY

## 症状

`answersWriteDecision` 对「命令文本提到受保护路径」的 shell 语句，一律按 `classifyStatement`
判定读写。未知/未列入只读集合的头部（`awk`、`sort`、`cut`、`uniq`、`comm`、`column`、`tac`、`nl`、
`fold`、`tr`、`base64` 以及 `python3 -c print(open(...))` 这类只读解释器一行）被判成写，
于是**纯读取**也被拒，且错误信息是「HITL write denied: … mutates a protected case directory」——
模型会以为自己在写。

实测（真实函数，案件 `case-e2e-fresh`，目标 `decisions/DECISIONS.md`；36 条常见只读命令，**16 条被拒**）：

```text
DENY  awk -F'|' '{print $2}' decisions/DECISIONS.md
DENY  sort decisions/DECISIONS.md
DENY  cut -d'|' -f2 decisions/DECISIONS.md
DENY  uniq decisions/DECISIONS.md
DENY  column -t -s'|' decisions/DECISIONS.md
DENY  tac decisions/DECISIONS.md
DENY  nl decisions/DECISIONS.md
DENY  fold -w 80 decisions/DECISIONS.md
DENY  tr -d ' ' < decisions/DECISIONS.md
DENY  base64 decisions/DECISIONS.md
DENY  python3 -c "print(open('decisions/DECISIONS.md').read()[:40])"
DENY  node -e "console.log(require('fs').readFileSync('decisions/DECISIONS.md','utf8').slice(0,40))"
DENY  perl -ne 'print if /DEC/' decisions/DECISIONS.md
DENY  ruby -e "puts File.read('decisions/DECISIONS.md')[0,40]"
allow cat/head/tail/sed -n/grep/wc/diff/xxd/od/file/stat/du/readlink/realpath/md5/shasum/jq/more/less
```

同一判定在真实会话里已经发生并被模型记录：

```text
tool/call  seq 599  bash: which bsim; echo "PATH=$PATH" | tr ':' '\n' | head -20; …
tool/result seq 600  Error: HITL write denied: a shell statement mutates a protected case directory
                     and cannot be attributed to one file
```

（`which bsim` 命中的原因是语句提到 `bsim`，见下；本条只讨论「只读命令被判写」。）

影响：Lead 的核心动作之一就是读 `decisions/DECISIONS.md`、`state.json`、`human/ANSWERS.json` 做判断。
用 `awk`/`cut`/`sort`/`column` 解析 markdown 表格是最自然的做法，被拒后模型要么改用 `cat`/`sed`（可行但绕），
要么把这当成产品故障去排查（实测一轮就此展开几十个 step）。

## 根因

`packages/bizsim-pack/src/hitl/egress.ts`：

- `classifyStatement()` 只把列入只读集合的头部判为 `read`，其余按写/未知处理（fail-closed 方向本身正确）；
- `statementTouchesProtected()` 在 `mentionsProtectedPath(statement)` 为真时，用
  `classifyStatement(...) !== 'read'` 决定是否算「触碰」：
  `awk … decisions/DECISIONS.md` 提到受保护路径 → 头部 `awk` 不在只读集合 → touched；
- 于是返回 `{ touched: true, entry: null }`，`shellMutationOf` 落到「a shell statement mutates a
  protected case directory」这条通用拒绝。

也就是说：**能力方向（未知即拒）是对的，但「只读命令」的集合过窄**，把只读的文本处理工具误伤了。
`tr`/`base64`/`tac` 之类并没有写盘能力；解释器一行也只做 `read`/`print`。

边界（必须不受影响）：真正的写仍要拒（`awk -i inplace`、`sort -o`、`sed -i`、`tee`、`> file`、解释器 `open(...,'w')`）；
`find`/`xargs`/`tar` 等既有规则不变；普通文件上的 `awk`/`sort` 已经可用，不应回退。

## 复现

```sh
cd <repo>
pnpm -s exec tsx -e '
import { answersWriteDecision } from "./packages/bizsim-pack/src/hitl/egress.ts";
const run = process.cwd() + "/runtime/e2e/wave1/runs/case-e2e-fresh";
const scope = { run, cases: [run], workspace: run + "/../.." };
for (const command of ["awk -F|\x27|\x27 \x27{print $2}\x27 decisions/DECISIONS.md".replace(/\x27/g, String.fromCharCode(39)), "sort decisions/DECISIONS.md", "cat decisions/DECISIONS.md"]) {
  const d = answersWriteDecision(scope, "bash", { command, workdir: run }, { cwd: run });
  console.log(d ? "DENY " : "allow", command, d?.reason ?? "");
}'
```

现网：前两条 DENY（理由是 write denied），第三条 allow。

## 本该红的检查

- `tests/hitl/egress.spec.ts` 的矩阵集中在「写必须拒」，没有「常见只读命令必须放行」的正向清单；
- `classifyStatement` 的只读集合没有以「工具 × 受保护路径」的形式被测试覆盖，所以新增/遗漏一个只读工具不会变红；
- 升级验收没有对真实模型的一轮做命令级审计（会话里 seq 599/600 的误拒没有被任何检查捕获）。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-796-shell-archive-bypasses-hitl-fence (`host-write-fence-completeness`; rejected check: R-019/R-023/R-029)
- 同组: BUG-796-shell-archive-bypasses-hitl-fence, BUG-797-read-only-shell-commands-denied-as-writes, BUG-800-workspace-cwd-fence-gap, BUG-801-view-session-can-write, BUG-807-shell-substitution-false-deny, BUG-808-state-json-obfuscation-bypass
- 不并组: BUG-809（regular-file I/O 读取阻塞）

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: common read-only text commands are allowed on protected case files
- 必须保持绿色：所有写路径仍被拒（`sed -i`、`tee`、`>`、`awk -i inplace`、`sort -o`、解释器写模式）；
  `which`/`type` 这类 PATH 查询不再误伤（可归入同一修复）；普通文件读取不变。

## 红绿证据

- 先红: awk/sort/cut/uniq/column/tac/nl/fold/tr/base64/comm/which/type in egress.spec.ts denied as protected writes before fix
- 后绿: npx vitest run tests/hitl/egress.spec.ts (33/33 passed)
- 变异: `pnpm backlog:prove-red BUG-797-read-only-shell-commands-denied-as-writes` RED then GREEN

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

`packages/bizsim-pack/src/hitl/egress.ts`（`classifyStatement`、`statementTouchesProtected`、`shellMutationOf`）·
`packages/bizsim-pack/src/lib/shell.ts`（`shellStatements`/`statementHead`）·
`tests/hitl/egress.spec.ts`。
