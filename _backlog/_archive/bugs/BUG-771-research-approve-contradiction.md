---
status: 已修
opened: 2026-12-14
severity: P2
fix: governed-write-and-audit-authority
family: governed-write-authority
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer2
review_note: backlog:prove-red BUG-771-research-approve-contradiction RED then GREEN (own case, own reverse patch)
---

# BUG-771: The intake skill tells the Lead to run a research-approve command the fence denies

## 症状

`presets/lead/skills/intake/SKILL.md` 要求 Lead 在人工批准后执行 `./bin/bsim research approve <run> --plan <id>`；真实 pre-execute 对该命令返回 `BIZSIM_HITL_SHELL_WRITE_DENIED`（裸 `bsim`、`./bin/bsim`、`node bin/bsim.mjs` 三种写法都拒绝）。同一权限却能通过另一条 CLI 拼写记录：

~~~text
bsim decide <case> --type research_approve --option approve --owner human --note plan=RP-1
# basis 阶段 exit 0，账本新增：
| DEC-002 | research_approve | basis | approve | none | user | confirmed | plan=RP-1 |
~~~

于是：文档让代理做一件被围栏拒绝的事；而同样的「人工批准」权威又可以通过 `decide` 记录。`plan.approved_by` 仍需指向该行才能解锁 web，因此这不是网页外泄的完整利用，而是策略面自相矛盾、且代理可能在研究流程里卡死。

## 根因

`caseCliVerdict`（`packages/bizsim-pack/src/hitl/egress.ts`）只把 `research approve` 判为写入并拒绝；`bsim decide` 的 `research_approve` 类型经 `DECISION_PHASES` 在 basis 可用，围栏的 `caseCliVerdict` 对 `decide` 返回 read。skill 文本与围栏各说一套。边界：`bsim research plan`（draft）必须继续允许；真正的人工批准必须仍有一条可达路径。

## 复现

~~~sh
# 在一个 basis 阶段案件：
node packages/bizsim-pack/scripts/bsim/cli.mjs research approve <case> --plan RP-1
# bsim: HITL write denied: research approval is a human decision ...
node packages/bizsim-pack/scripts/bsim/cli.mjs decide <case> --type research_approve --option approve --owner human --note plan=RP-1
# DEC-002（exit 0）
~~~

## 本该红的检查

contract-space：skill 的「代理可执行步骤」与围栏的 deny 列表没有一致性检查；`decide` 的 research_approve 类型没有与 `research approve` 共享一个权限谓词。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-774（publish 拒绝的审计行）、BUG-779（research plan 的守卫）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `the research approval authority has one owner across bsim research approve and bsim decide`
- 边界: `bsim research plan` 的 draft 写入仍允许；真正的人工批准路径仍有文档。

## 红绿证据

- 先红: `bsim research approve` 被拒，但 `bsim decide --type research_approve` 返回 ALLOW（同一人工批准两扇门）。`pnpm backlog:prove-red BUG-771-research-approve-contradiction` 在一次性 worktree 里应用下补丁后复现该失败，失败用例为 `tests/hitl/egress.spec.ts :: the research approval authority has one owner across bsim research approve and bsim decide`。
- 后绿: 同一用例在当前树上通过；本卡修复见 `fix: governed-write-and-audit-authority`。
- 变异: `pnpm backlog:prove-red BUG-771-research-approve-contradiction` → RED then GREEN（反向补丁 = 本卡 owner 文件的修复；同组共用 hunk 时补丁相同，各自跑自己的用例）。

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
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index 17282fcd..b75e7627 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -105,16 +105,2 @@ const WRITE_PRIMITIVE = new RegExp([
 
-/** Every redirect target in one statement: a `<` source is a read, `>&N` a descriptor. */
-export function redirectTargets(statement: readonly string[]): string[] {
-  const out: string[] = []
-  for (let index = 0; index < statement.length; index += 1) {
-    const match = REDIRECT_TOKEN.exec(statement[index] ?? '')
-    if (!match) continue
-    if ((match[2] ?? '').startsWith('<')) continue
-    const inline = (match[3] ?? '').trim()
-    const target = inline !== '' ? inline : (statement[index + 1] ?? '')
-    if (target !== '' && !target.startsWith('&')) out.push(target)
-  }
-  return out
-}
-
 /**
@@ -134,28 +120,4 @@ export function shellWriteTargets(command: string, baseDir: string): string[] {
   let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
-  /** `NAME=value` seen earlier in this command, so `> "$f"` can be resolved. */
-  const vars = new Map<string, string>()
-  const expand = (text: string): string => text.replace(
-    /\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g,
-    (whole: string, braced?: string, bare?: string): string => vars.get(braced ?? bare ?? '') ?? whole,
-  )
-  const resolve = (raw: string): string => {
-    const target = expand(raw)
-    return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
-  }
-  // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
-  // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
-  for (const body of heredocBodies(command)) {
-    if (!WRITE_PRIMITIVE.test(body)) continue
-    for (const literal of quotedPathLiterals(body)) targets.push(resolve(literal))
-  }
-  // `ls <path> | xargs -I{} tee {}`: the path reaches the writer on stdin, so a
-  // consumer stage adopts the paths named to its left (BUG-751).
-  for (const stage of pipelineConsumers(command)) {
-    for (const literal of stage.sources) targets.push(resolve(literal))
-  }
+  const resolve = (target: string): string => path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
   for (const statement of shellStatements(command.replaceAll('\\', '/'))) {
-    for (const word of statement) {
-      const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(word)
-      if (assignment?.[1] !== undefined) vars.set(assignment[1], expand(assignment[2] ?? ''))
-    }
     const head = (statement[0] ?? '').toLowerCase().replace(/^.*\//, '')
@@ -167,3 +129,10 @@ export function shellWriteTargets(command: string, baseDir: string): string[] {
     // Every redirect target is a write; a `<` source is a read.
-    for (const target of redirectTargets(statement)) targets.push(resolve(target))
+    for (let index = 0; index < statement.length; index += 1) {
+      const match = REDIRECT_TOKEN.exec(statement[index] ?? '')
+      if (!match) continue
+      if ((match[2] ?? '').startsWith('<')) continue
+      const inline = (match[3] ?? '').trim()
+      const target = inline !== '' ? inline : (statement[index + 1] ?? '')
+      if (target !== '' && !target.startsWith('&')) targets.push(resolve(target))
+    }
     const args = statement.slice(1)
@@ -209,54 +178,2 @@ export function shellWriteTargets(command: string, baseDir: string): string[] {
 
-const HEREDOC_MARKER = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g
-
-/** The bodies of every heredoc in one command, in order. */
-function heredocBodies(command: string): string[] {
-  const bodies: string[] = []
-  const lines = command.split('\n')
-  for (let index = 0; index < lines.length; index += 1) {
-    const line = lines[index] ?? ''
-    HEREDOC_MARKER.lastIndex = 0
-    const marker = HEREDOC_MARKER.exec(line)
-    const delimiter = marker?.[2]
-    if (delimiter === undefined) continue
-    const body: string[] = []
-    for (index += 1; index < lines.length; index += 1) {
-      if ((lines[index] ?? '').trim() === delimiter) break
-      body.push(lines[index] ?? '')
-    }
-    bodies.push(body.join('\n'))
-  }
-  return bodies
-}
-
-/** Path-shaped string literals in one script body. */
-function quotedPathLiterals(text: string): string[] {
-  const out: string[] = []
-  for (const match of text.matchAll(/(['"])([^'"\n]+)\1/g)) {
-    const value = match[2] ?? ''
-    if (value !== '' && (value.includes('/') || /\.[A-Za-z0-9]+$/.test(value))) out.push(value)
-  }
-  return out
-}
-
-/** A stage that consumes stdin destructively, plus the paths named to its left. */
-function pipelineConsumers(command: string): Array<{ readonly sources: string[] }> {
-  const parts = command.split('\n').flatMap(line => line.split(/(?<!\|)\|(?!\|)/))
-  if (parts.length < 2) return []
-  const consumers: Array<{ readonly sources: string[] }> = []
-  for (let index = 1; index < parts.length; index += 1) {
-    const stage = (parts[index] ?? '').trim()
-    const head = (stage.split(/\s+/)[0] ?? '').toLowerCase().replace(/^.*\//, '')
-    // Only `xargs` consumes the path on stdin and then writes it. `sed -n`,
-    // `tee work/copy.md`, `cp -t work` all read the path; treating them as
-    // writers made a legitimate `cat VALIDATE.md | sed -n 1p` permanently
-    // tamper-flagged, because the audit source is an immutable session log.
-    if (head !== 'xargs') continue
-    const sources = parts.slice(0, index).flatMap(part => quotedPathLiterals(part)
-      .concat((part.match(/(?:^|\s)([^\s|;&'"]+\/[^\s|;&'"]*)/g) ?? []).map(token => token.trim())))
-    if (sources.length > 0) consumers.push({ sources })
-  }
-  return consumers
-}
-
 /**
diff --git b/packages/bizsim-pack/src/shared/contracts.ts a/packages/bizsim-pack/src/shared/contracts.ts
index 999154f9..b3a520f8 100644
--- b/packages/bizsim-pack/src/shared/contracts.ts
+++ a/packages/bizsim-pack/src/shared/contracts.ts
@@ -58,3 +58,2 @@ export const BIZSIM_ERROR_CODES = {
   DECISIONS_WRITE_DENIED: 'BIZSIM_DECISIONS_WRITE_DENIED',
-  STATE_WRITE_DENIED: 'BIZSIM_STATE_WRITE_DENIED',
   SHELL_UNBOUND_RESTRICTED: 'BIZSIM_SHELL_UNBOUND_RESTRICTED',
diff --git b/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md a/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
index 61f8ea90..f6100411 100644
--- b/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
@@ -34,6 +34,4 @@ description: Use when a new BP arrives and the Lead must run H0 — write the fr
    (before `basis_authorize`); at H0 include the draft in the H0 card but
-   approve it only after `basis`. The approval itself is human-only: ask the
-   human to record it, or record it from outside the session — the fence denies
-   `bsim research approve` and `bsim decide --type research_approve` to agents,
-   so do not run either, and do not re-spell the approval another way.
+   approve it only after `basis`. Then record
+   `./bin/bsim research approve <run> --plan <plan_id>` after human approval.
    Do not fetch before approval; `web_search` is unavailable and `web_fetch` is
```

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`、`packages/bizsim-pack/scripts/bsim/commands/research.ts`、`packages/bizsim-pack/src/lib/ledger.ts`、`tests/hitl/egress.spec.ts`。
