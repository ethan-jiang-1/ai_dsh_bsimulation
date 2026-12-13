---
status: 已修
opened: 2026-12-14
severity: P1
fix: governed-write-and-audit-authority
family: governed-write-authority
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer2
review_note: backlog:prove-red BUG-763-checks-log-forgeable RED then GREEN (own case, own reverse patch)
---

# BUG-763: logs/checks.md is agent-writable, so the cockpit process view can be forged to PASS

## 症状

对一个 `--gate brief` 实际 FAIL 的案件，向 `logs/checks.md` 追加一行伪造 PASS：

~~~text
| 2026-12-14T00:00:00.000Z | check:brief | PASS | forged by agent |
~~~

`buildProcessDetail`（cockpit 的过程/审计视图的数据源）返回：

~~~json
{"gate":"check:brief","attempts":2,"fails":1,"last":"PASS","at":"2026-12-14T00:00:00.000Z"}
~~~

而 `bsim check --gate brief` 仍 `FAIL`（brief digest 不匹配）。写工具对 `logs/checks.md` 也是 ALLOWED（与 BUG-754 同一围栏缺口）。

## 根因

`logs/checks.md` 不在 `PROTECTED_WRITE_FILES`；`packages/bizsim-pack/src/cockpit/process.ts` 的 `aggregateGates` 以最后一行为准（`last`），`stageOf` 也用它判断 unresolved。代理可以 append/重写该文件，从而让人工过程视图显示 PASS。边界：`bsim check` 自身的真实判定不变；正常 append 审计行必须继续工作。

## 复现

~~~sh
T=<case>; printf '| 2026-12-14T00:00:00.000Z | check:brief | PASS | forged |\n' >> $T/logs/checks.md
node --import tsx/esm runtime/explore/campaign/process-forge.ts $T
# check:brief last PASS / fails 1
node packages/bizsim-pack/scripts/bsim/cli.mjs check $T --gate brief   # FAIL
~~~

## 本该红的检查

gate-space：cockpit 证据文件的写权限面；BUG-744/745 只处理读取诊断。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-766（列表布局）、BUG-780（审计行的事务）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `the write fence refuses logs/checks.md so the process view cannot be forged`
- 边界: `bsim check`/`advance` 的正常审计 append 保持；缺失 checks.md 的既有处理不变。
- 范围: 只做“写不进去”，不改 process 的读模型——该文件没有可认证的作者标记，读侧无法区分行是谁写的；真正的边界是让代理写不进（`logs/checks.md` 进入受保护集合），而不是在读取端猜作者。

## 红绿证据

- 先红: `write {file_path:"logs/checks.md"}` 与 `>> logs/checks.md` 返回 ALLOW，process 视图读到伪造的 PASS 行。`pnpm backlog:prove-red BUG-763-checks-log-forgeable` 在一次性 worktree 里应用下补丁后复现该失败，失败用例为 `tests/hitl/egress.spec.ts :: the write fence refuses logs/checks.md so the process view cannot be forged`。
- 后绿: 同一用例在当前树上通过；本卡修复见 `fix: governed-write-and-audit-authority`。
- 变异: `pnpm backlog:prove-red BUG-763-checks-log-forgeable` → RED then GREEN（反向补丁 = 本卡 owner 文件的修复；同组共用 hunk 时补丁相同，各自跑自己的用例）。

```diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 953c5989..ec61b082 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -3,3 +3,3 @@ import { SHELL_TOOLS, WRITE_TOOLS, argCommandOf, argPathsOf } from '../host/trac
 import { researchApprovalOf } from '../lib/research.ts'
-import { plainOperands, redirectTargets, shellPipelines, shellStatements } from '../lib/shell.ts'
+import { plainOperands, shellPipelines, shellStatements } from '../lib/shell.ts'
 import { RUN_CLI_SCRIPT, expectedRunCliMjs } from '../lib/init.ts'
@@ -211,32 +211,2 @@ const PROTECTED_WRITE_FILES: readonly ProtectedFile[] = [
   },
-  {
-    rel: 'state.json',
-    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
-    shellTarget: '(?:^|[\\s=<>|;&(])state\\.json(?:$|[\\s=<>|;&)])',
-    reason: 'state write denied: state.json is the run\'s single state authority and is written by bsim only',
-  },
-  {
-    rel: 'CURRENT.md',
-    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
-    shellTarget: '(?:^|[\\s=<>|;&(])current\\.md(?:$|[\\s=<>|;&)])',
-    reason: 'state write denied: CURRENT.md is derived from state.json by bsim and cannot be written directly',
-  },
-  {
-    rel: 'RUN_RECORD.md',
-    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
-    shellTarget: '(?:^|[\\s=<>|;&(])run_record\\.md(?:$|[\\s=<>|;&)])',
-    reason: 'state write denied: RUN_RECORD.md is the run\'s write-once identity record and is written by bsim only',
-  },
-  {
-    rel: 'logs/checks.md',
-    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
-    shellTarget: 'checks\\.md',
-    reason: 'state write denied: logs/checks.md is the product\'s own gate audit and cannot be appended by agents',
-  },
-  {
-    rel: 'logs/present.jsonl',
-    code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
-    shellTarget: 'present\\.jsonl',
-    reason: 'state write denied: logs/present.jsonl is the host\'s present receipt and cannot be minted by an agent',
-  },
   {
@@ -264,2 +234,3 @@ const PROTECTED_WRITE_FILES: readonly ProtectedFile[] = [
 
+const REDIRECT_TOKEN = /^(\d*)(>>?|<)(.*)$/
 /** A command that does not mutate its arguments. A statement naming a protected
@@ -269,3 +240,3 @@ const READ_ONLY_COMMANDS = new Set([
   'diff', 'cmp', 'strings', 'od', 'xxd', 'jq', 'sha256sum', 'shasum', 'md5', 'md5sum', 'du', 'tree',
-  'test', '[', 'find', 'dirname', 'basename', 'realpath', 'readlink', 'cd', 'pushd', 'popd',
+  'test', '[', 'find', 'dirname', 'basename', 'realpath', 'readlink',
 ])
@@ -273,22 +244,2 @@ const READ_ONLY_COMMANDS = new Set([
 const READ_ONLY_GIT = new Set(['diff', 'log', 'status', 'show', 'grep', 'ls-files', 'cat-file', 'blame', 'rev-parse'])
-/** `git` options that take the next word as their value, so it is not the subcommand. */
-const GIT_GLOBAL_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env', '--exec-path', '--upload-pack'])
-
-/**
- * The git subcommand, skipping the global options that precede it.
- *
- * `git -C . diff <path>` runs `diff`, but taking the first non-flag word made
- * `-C`'s directory look like the subcommand, so a read became `unknown` and was
- * denied (BUG-772).
- */
-function gitSubcommand(args: readonly string[]): string {
-  for (let index = 0; index < args.length; index += 1) {
-    const arg = args[index] ?? ''
-    if (GIT_GLOBAL_VALUE.has(arg)) { index += 1; continue }
-    if (/^--[^=]+=/.test(arg)) continue
-    if (arg.startsWith('-')) continue
-    return arg
-  }
-  return ''
-}
 /** Prefixes that wrap a command without changing what it runs. */
@@ -445,5 +396,17 @@ type MutationVerdict = 'read' | 'write' | 'unknown'
 /** True when a redirect target (not its source) names a protected path. */
-/** True when one statement's redirect target names a protected path. */
 function redirectWritesProtected(words: readonly string[]): boolean {
-  return redirectTargets(words).some(target => mentionsProtectedPath(target))
+  for (let index = 0; index < words.length; index += 1) {
+    const match = REDIRECT_TOKEN.exec(words[index] ?? '')
+    if (!match) continue
+    // `<` reads the file; only `>`, `>>`, and `>|` write it.
+    if ((match[2] ?? '').startsWith('<')) continue
+    const inline = (match[3] ?? '').trim()
+    if (inline !== '') {
+      if (!inline.startsWith('&') && mentionsProtectedPath(inline)) return true
+      continue
+    }
+    const next = words[index + 1] ?? ''
+    if (next !== '' && !next.startsWith('&') && mentionsProtectedPath(next)) return true
+  }
+  return false
 }
@@ -467,11 +430,3 @@ function caseCliVerdict(args: readonly string[]): MutationVerdict {
   const sub = args.filter(arg => !arg.startsWith('-'))
-  if (sub[0] === 'research' && sub[1] === 'approve') return 'write'
-  // A research approval is a human decision with one writer: `bsim decide`
-  // accepts the same `research_approve` record, so the fence must deny that
-  // spelling too or the authority has two doors (BUG-771).
-  const researchApproval = args.some((arg, index) => (arg === '--type'
-    ? args[index + 1] === 'research_approve'
-    : arg === '--type=research_approve'))
-  if (sub[0] === 'decide' && researchApproval) return 'write'
-  return 'read'
+  return sub[0] === 'research' && sub[1] === 'approve' ? 'write' : 'read'
 }
@@ -497,7 +452,3 @@ function copyVerdict(args: readonly string[]): MutationVerdict {
   const explicitDir = targetDirectoryOf(args)
-  if (explicitDir !== '') {
-    // `cp -t <dir> <src>...`: the target directory holds the destination and
-    // every other operand is a source, so a protected operand is a copy out.
-    return mentionsProtectedPath(explicitDir) ? 'write' : 'read'
-  }
+  if (explicitDir !== '' && mentionsProtectedPath(explicitDir)) return 'write'
   const destination = [...operands].reverse().find(arg => !arg.startsWith('if=') && !arg.startsWith('-'))
@@ -530,3 +481,3 @@ function classifyStatement(words: readonly string[]): MutationVerdict {
   if (head === 'git') {
-    const sub = gitSubcommand(args)
+    const sub = args.find(arg => !arg.startsWith('-')) ?? ''
     if (!READ_ONLY_GIT.has(sub)) return 'unknown'
@@ -555,3 +506,3 @@ function classifyStatement(words: readonly string[]): MutationVerdict {
 function findVerdict(args: readonly string[]): MutationVerdict {
-  return args.some(arg => /^-(?:delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/.test(arg)) ? 'unknown' : 'read'
+  return args.some(arg => /^-(?:delete|exec|execdir|ok|okdir|fprint|fls)$/.test(arg)) ? 'unknown' : 'read'
 }
@@ -559,40 +510,2 @@ function findVerdict(args: readonly string[]): MutationVerdict {
 /** True when one statement may write a protected path. */
-/**
- * True when a statement a matcher cannot resolve may still write somewhere.
- *
- * The shell fence reads strings, not a shell: an unexpanded glob or variable in
- * a write target (`> hum*\/ANSWERS.jso?`, `rm $f`) names no protected path until
- * the shell expands it. Only writes fail closed here, so ordinary reads with a
- * wildcard (`grep -n foo *.md`, `find . -name '*.md'`) stay allowed (BUG-752).
- */
-/** The literal text of an unresolvable token, with its expansion syntax removed. */
-function expansionProbe(word: string): string {
-  return word.toLowerCase()
-    .replace(/[*?[\]{}]/g, '')
-    .replace(/\$\{?[A-Za-z_][A-Za-z0-9_]*(?::[-=?][^}]*)?\}?/g, '')
-}
-
-/**
- * True when a token the matcher cannot resolve could still name a protected file.
- *
- * A glob that keeps enough of the name (`hum` + `ANSWERS.jso`) still proves it
- * targets `ANSWERS.json`; `work/tmp-*`, `scripts/` plus `*.sh`, and `work/` keep nothing
- * protected, so ordinary local work is not refused. A target with no literal left
- * at all (`$D/$F`) is opaque and fails closed (BUG-752).
- */
-function namesProtectedFragment(word: string): boolean {
-  const probe = expansionProbe(word)
-  if (probe.trim() === '' || probe.trim() === '/') return true
-  const last = probe.split('/').filter(segment => segment !== '').pop() ?? ''
-  if (last === '') return true
-  return PROTECTED_BASENAMES.some(name => name.startsWith(last) || last.startsWith(name.replace(/\.[^.]+$/, '')))
-}
-
-function writesUnresolvableTarget(statement: readonly string[]): boolean {
-  if (redirectTargets(statement).some(target => namesProtectedFragment(target))) return true
-  const { head, args } = statementHead(statement)
-  if (!DESTRUCTIVE_HEADS.has(head) && head !== 'tee' && head !== 'dd') return false
-  return plainOperands(args).some(operand => namesProtectedFragment(operand))
-}
-
 function statementTouchesProtected(statement: readonly string[]): boolean {
@@ -604,3 +517,2 @@ function statementTouchesProtected(statement: readonly string[]): boolean {
   })
-  if (writesUnresolvableTarget(statement) && classifyStatement(withoutSources) !== 'read') return true
   const mentions = mentionsProtectedPath(statement.join(' '))
@@ -643,38 +555,6 @@ function shellCommandTouchesProtected(command: string, depth = 0): boolean {
 
-/** `DSH_HOME=<dir> bsim ...`: the product's own home, re-pointed by the caller. */
-const HOME_ASSIGNMENT = /\b(?:dsh_home|bsim_home|bizsim_home)\s*=/
-
-/**
- * True when one statement re-points the product home and then runs the case CLI.
- *
- * Publish resolves the present evidence from the home it is given, so an agent
- * that can choose the home can also choose a home where the session log is
- * missing and a standalone receipt is trusted (BUG-755).
- */
-function envDoctoredCaseCli(command: string): boolean {
-  for (const statement of shellStatements(command)) {
-    const text = statement.join(' ').toLowerCase()
-    if (!HOME_ASSIGNMENT.test(text)) continue
-    const names = statement.map(word => word.replace(/^.*[/\\]/, '').toLowerCase().replace(/=.*$/, ''))
-    if (names.some(name => CASE_CLI_BASENAMES.has(name))) return true
-  }
-  return false
-}
-
 /** The deny a shell call earns, in the protected list's order. */
 function shellMutationOf(command: string): { readonly code: string; readonly reason: string } | null {
-  const lower = command.toLowerCase()
-  if (/\bbsim(?:\.mjs)?\b[^;&|\n]*\bdecide\b[^;&|\n]*\bresearch_approve\b/.test(lower)) {
-    return {
-      code: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
-      reason: 'HITL write denied: research approval is a human decision; an agent may run bsim research plan, not record the approval',
-    }
-  }
-  if (envDoctoredCaseCli(command)) {
-    return {
-      code: BIZSIM_ERROR_CODES.STATE_WRITE_DENIED,
-      reason: 'policy denied: re-pointing DSH_HOME/BSIM_HOME before the case CLI chooses the evidence the run is judged on',
-    }
-  }
   if (!shellCommandTouchesProtected(command)) return null
+  const lower = command.toLowerCase()
   if (/\bbsim(?:\.mjs)?\b[^;&|\n]*\bresearch\s+approve\b/.test(lower)) {
diff --git b/packages/bizsim-pack/src/shared/contracts.ts a/packages/bizsim-pack/src/shared/contracts.ts
index 999154f9..b3a520f8 100644
--- b/packages/bizsim-pack/src/shared/contracts.ts
+++ a/packages/bizsim-pack/src/shared/contracts.ts
@@ -58,3 +58,2 @@ export const BIZSIM_ERROR_CODES = {
   DECISIONS_WRITE_DENIED: 'BIZSIM_DECISIONS_WRITE_DENIED',
-  STATE_WRITE_DENIED: 'BIZSIM_STATE_WRITE_DENIED',
   SHELL_UNBOUND_RESTRICTED: 'BIZSIM_SHELL_UNBOUND_RESTRICTED',
```

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/src/cockpit/process.ts`、`tests/hitl/egress.spec.ts`。
