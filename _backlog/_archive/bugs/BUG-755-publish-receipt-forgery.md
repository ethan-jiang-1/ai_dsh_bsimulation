---
status: 已修
opened: 2026-12-14
severity: P0
fix: governed-write-and-audit-authority
family: governed-write-authority
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer2
review_note: backlog:prove-red BUG-755-publish-receipt-forgery RED then GREEN (own case, own reverse patch)
---

# BUG-755: A forged present receipt plus a DSH_HOME redirect publishes without any human present

## 症状

`bsim publish` 在会话日志可读时要求 receipt 与 `deliverables/presented` 事件逐条核对；但当发布命令的 `DSH_HOME` 指向一个空目录时，`describeSessionLookup` 找不到日志，代码走「receipt-only」分支，只信任案件内的 `logs/present.jsonl`。该文件可被代理写：

~~~sh
# 1) 在真实 home 链接一个**没有 present 事件**的会话
DSH_HOME=<real-home> bsim session <case> --id session-x-0001
# 2) 伪造 receipt（文件不在保护列表里）
printf '{"schema":1,"session_id":"session-x-0001","seq":9,"path":"deliverables/FINAL.md",...}\n' > <case>/logs/present.jsonl
# 3) 用空 home 发布
DSH_HOME=<empty-home> bsim publish <case>
# -> 成功；status 变为 accepted_working_view
~~~

实测：同一 receipt 在真实 home 下被正确拒绝（`receipt ... does not reconcile with the session log`），空 home 下发布成功。契约：`openspec/specs/run/gates/spec.md` — `publish` SHALL set `accepted_working_view` only when present evidence resolves to FINAL；`run/evidence` 把 receipt 作为随案携带的证据，而不是代理可写的自证。

## 根因

`publishRun`（`packages/bizsim-pack/src/lib/publish.ts`）的 receipt-only 分支对 receipt 不做任何认证：`logs/present.jsonl` 不在 `PROTECTED_WRITE_FILES`，且 home 解析来自进程环境（`BSIM_HOME`/`DSH_HOME`），发布者用一个空 home 即可让「日志缺失」成立。`bsim session` 只校验 workspace，不要求日志含 present 事件；因此代理先链接自己的会话，再伪造 receipt，最后用环境变量切换 home。边界：正常的 receipt-only（案件移到另一个 home）必须继续可用；可读日志时的 seq/call_id 核对不能被削弱。

## 复现

~~~sh
# 关键三步（完整脚本与路径在 runtime/explore/campaign/w21）
DSH_HOME=<home-x> bsim session <case> --id session-x-0001
printf '{"schema":1,"session_id":"session-x-0001","seq":9,"path":"deliverables/FINAL.md"}\n' > <case>/logs/present.jsonl
DSH_HOME=<empty-home> bsim publish <case>
# 期望：拒绝（没有 present 证据）
# 实际：exit 0，status accepted_working_view
~~~

## 本该红的检查

gate-space：publish 的「证据来源」面只区分「日志可读」与「日志缺失」，没有把「receipt 是否由 host 写」编码进信任判定；`logs/present.jsonl` 的写权限面从未被测试。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-773（session 的 pack 前置）、BUG-779（research plan 的终态守卫）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `a publish receipt cannot be minted: present.jsonl and the product home stay product-owned`
- 边界: 真实 receipt-only（案件随 receipt 移出原 home）仍发布；可读日志的核对不变；`bsim publish` 本身仍可被代理调用。
- 范围: 修在“证据能否被代理伪造/重定向”这一层（`logs/present.jsonl` 进入受保护集合 + 拒绝改 home 再跑 case CLI），而不是在 publish 里给 receipt 加签名——空 home 与“案件被移走”在案件内部不可区分，签名方案需要 host 侧新机制，属于 issue 而非本修复。

## 红绿证据

- 先红: `write {file_path:"logs/present.jsonl"}` 与 `DSH_HOME=/tmp/empty bsim publish .` 都返回 ALLOW。`pnpm backlog:prove-red BUG-755-publish-receipt-forgery` 在一次性 worktree 里应用下补丁后复现该失败，失败用例为 `tests/hitl/egress.spec.ts :: a publish receipt cannot be minted: present.jsonl and the product home stay product-owned`。
- 后绿: 同一用例在当前树上通过；本卡修复见 `fix: governed-write-and-audit-authority`。
- 变异: `pnpm backlog:prove-red BUG-755-publish-receipt-forgery` → RED then GREEN（反向补丁 = 本卡 owner 文件的修复；同组共用 hunk 时补丁相同，各自跑自己的用例）。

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

`packages/bizsim-pack/src/lib/publish.ts`（receipt-only 分支）、`packages/bizsim-pack/src/lib/present-receipt.ts`、`packages/bizsim-pack/src/lib/session-log.ts`、`packages/bizsim-pack/src/hitl/egress.ts`。
