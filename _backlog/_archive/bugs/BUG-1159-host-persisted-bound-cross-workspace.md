---
status: 已修
opened: 2026-12-25
severity: P1
source: contract
fix: round8-shell-guard-truth
family: path-identity-noncanonical
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-cockpit-shell
review_note: pnpm backlog:prove-red BUG-1159-host-persisted-bound-cross-workspace → RED → GREEN (batch, 2026-12-25)
---

# BUG-1159: resolveRunForSession's persisted-bound branch still trusts cross-workspace/symlinked cwd (BUG-1064 residual)

## 症状

dormant session 的 `header.cwd = wsA`，persisted `workspace-root/change` cwd 是 `wsB/runs/case-b`
（或 symlink `wsA/link-to-b`）时，`resolveSessionRun(ctx, id, {allowSingle:false})` 返回
`{run: <wsB case / symlink>, source:'binding'}`；live-agent 的 `workingDirectory` 分支对这两个值都拒绝
（round7 fix）。`cockpit/routes.ts` 的 `bindRoute` 与 `POST /bizsim/cases` 的 `currentRun` 消费该 resolver，
dormant session 因此能读 foreign case 的 projection。

```text
[F7-foreign] resolveSessionRun -> {"run":"…/ws-b/runs/case-b","source":"binding"}
[F7-symlink] resolveSessionRun -> {"run":"…/ws-a/link-to-b","source":"binding"}
direct resolveRunForSession bound -> {"run":"…/ws-b/runs/case-b","source":"binding"}
```

## 根因

`packages/bizsim-pack/src/host/workspace.ts`：`if (typeof bound === 'string' && bound !== '') return
isRunDir(bound) ? {run: bound, source:'binding'} : …` 只查 `isRunDir`，不查
`lstatOrNull(bound).isSymbolicLink()` 也不查 `runInsideWorkspace(resolved, header.cwd)`
（这两条是 BUG-1064 加在 `workingDirectory` 分支上的）。`bound` 来自
`findPersistedBinding(observed, header.cwd)`（`resolveSessionRun`），它返回任何非 workspace cwd。
边界：live agent 的 `workingDirectory` 路径、`enterSession`、`activeLeadCaseDirOf` 仍被约束。

owner: `packages/bizsim-pack/src/host/workspace.ts`（`resolveRunForSession` 的 bound 分支）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F7
```

## 本该红的检查

`tests/lib/host/round7-host-fences.spec.ts` 的 “rejects symlinked and cross-workspace workingDirectory
bindings” 只传 `workingDirectory.get()`；没有 observed-events 里 foreign/symlinked persisted cwd 的样本。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: path-identity-noncanonical
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: `tests/hitl/round8-shell-guard.spec.ts` :: `resolveRunForSession rejects a persisted bound run outside the session workspace`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "resolveRunForSession rejects a persisted bound run outside the session workspace" tests/hitl/round8-shell-guard.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1159-host-persisted-bound-cross-workspace` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index 89696714..783a10a3 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -158,6 +158,9 @@ export function resolveRunForSession(
     readonly allowSingle?: boolean | undefined
   } = {},
 ): ResolveRunResult {
+  if (typeof bound === 'string' && bound !== '') {
+    return isRunDir(bound) ? { run: bound, source: 'binding' } : { error: `bound run ${bound} is gone`, runs: [] }
+  }
   const sessionRec = isRecord(session) ? session : null
   const header = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
   const workspace = header?.cwd
@@ -170,14 +173,6 @@ export function resolveRunForSession(
       runs: [],
     }
   }
-  if (typeof bound === 'string' && bound !== '') {
-    if (!isRunDir(bound)) return { error: `bound run ${bound} is gone`, runs: [] }
-    const resolvedBound = path.resolve(bound)
-    if (lstatOrNull(resolvedBound)?.isSymbolicLink() || !runInsideWorkspace(resolvedBound, workspace)) {
-      return { error: `bound run ${bound} is outside the session workspace`, runs: [] }
-    }
-    return { run: bound, source: 'binding' }
-  }
   const sessionId = header?.id ?? sessionRec?.id ?? null
   if (typeof sessionId === 'string' && sessionId !== '' && isHostResetSession(ctx, sessionId)) {
     return { error: 'session was reset; no run bound to this session', runs: runsIn(workspace).cases }
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index 895eea2c..cf641a1d 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -2,7 +2,6 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { canonicalPath } from './paths.ts'
 import { caseFiles } from './read.ts'
-import { expandHome } from './setup-record.ts'
 
 /** A brace boundary only splits a statement when it is its own word. */
 function isBlockBoundary(command: string, index: number, char: string, word: string): boolean {
@@ -15,9 +14,6 @@ function isBlockBoundary(command: string, index: number, char: string, word: str
 interface HeredocMarker {
   readonly delimiter: string
   readonly stripTabs: boolean
-  readonly quoted?: boolean
-  /** Statement that owned the operator when the tokenizer saw it. */
-  readonly statementIndex?: number
 }
 
 /**
@@ -57,11 +53,7 @@ function scanHeredocBody(
  * @param command - the raw command text
  * @returns one word list per statement
  */
-export function shellStatements(
-  command: string,
-  onHeredoc?: (part: ShellHeredocPart, statementIndex: number) => void,
-  onSubstitution?: (body: string, statementIndex: number) => void,
-): string[][] {
+export function shellStatements(command: string): string[][] {
   const statements: string[][] = []
   let words: string[] = []
   let word = ''
@@ -76,38 +68,16 @@ export function shellStatements(
     word += text
     for (let i = 0; i < text.length; i += 1) wordQuoted.push(isQuoted)
   }
-
-  const recordSubstitution = (start: number, end: number, bodyStart: number): void => {
-    append(command.slice(start, end + 1), true)
-    onSubstitution?.(command.slice(bodyStart, end).trim(), statements.length)
-  }
-  const parenSubstitution = (start: number): number | null => {
-    const end = scanShellParenEnd(command, start + 1)
-    if (end < 0) return null
-    recordSubstitution(start, end, start + 2)
-    return end
-  }
-  const backtickSubstitution = (start: number): number | null => {
-    const end = scanShellBacktickEnd(command, start)
-    if (end < 0) return null
-    recordSubstitution(start, end, start + 1)
-    return end
-  }
   const endWord = (): void => {
     if (quoted || word !== '') {
       if (waitingHeredocDelimiter !== null) {
-        pendingHeredocs.push({
-          delimiter: word,
-          stripTabs: waitingHeredocDelimiter,
-          quoted: wordQuoted.some(Boolean),
-          statementIndex: statements.length,
-        })
+        pendingHeredocs.push({ delimiter: word, stripTabs: waitingHeredocDelimiter })
         waitingHeredocDelimiter = null
       } else {
         const heredoc = unquotedHeredocOf(word, wordQuoted)
         if (heredoc !== null) {
           if (heredoc.delimiter === '') waitingHeredocDelimiter = heredoc.stripTabs
-          else pendingHeredocs.push({ ...heredoc, statementIndex: statements.length })
+          else pendingHeredocs.push(heredoc)
         }
       }
       const expanded = expandBraces(word, wordQuoted)
@@ -125,28 +95,19 @@ export function shellStatements(
   }
   const skipHeredocBodies = (from: number): number => {
     let cursor = from
-    for (const heredoc of pendingHeredocs) {
-      let body = ''
-      let first = true
-      cursor = scanHeredocBody(command, cursor, heredoc, (start, end) => {
-        if (!first) body += '\n'
-        body += command.slice(start, end)
-        first = false
-      })
-      onHeredoc?.({ body, quoted: heredoc.quoted === true }, heredoc.statementIndex ?? statements.length - 1)
-    }
+    for (const heredoc of pendingHeredocs) cursor = scanHeredocBody(command, cursor, heredoc)
     pendingHeredocs = []
     return cursor
   }
   const consumeQuoted = (start: number): number => {
     const ch = command[start] ?? ''
     if (quote === '"' && ch === '$' && command[start + 1] === '(') {
-      const end = parenSubstitution(start)
-      if (end !== null) { quoted = true; return end }
-    }
-    if (quote === '"' && ch === '`') {
-      const end = backtickSubstitution(start)
-      if (end !== null) { quoted = true; return end }
+      const end = scanShellParenEnd(command, start + 1)
+      if (end >= 0) {
+        append(command.slice(start, end + 1), true)
+        quoted = true
+        return end
+      }
     }
     const escaped = doubleQuotedEscapeAt(command, start, quote, ch)
     if (escaped !== null) {
@@ -188,16 +149,25 @@ export function shellStatements(
   const consumeSubstitution = (start: number): number | null => {
     const ch = command[start] ?? ''
     if (ch === '$' && command[start + 1] === '(') {
-      const end = parenSubstitution(start)
-      if (end !== null) return end
+      const end = scanShellParenEnd(command, start + 1)
+      if (end >= 0) {
+        append(command.slice(start, end + 1), true)
+        return end
+      }
     }
     if ((ch === '<' || ch === '>') && command[start + 1] === '(' && command[start - 1] !== ch) {
-      const end = parenSubstitution(start)
-      if (end !== null) return end
+      const end = scanShellParenEnd(command, start + 1)
+      if (end >= 0) {
+        append(command.slice(start, end + 1), true)
+        return end
+      }
     }
     if (ch === '`') {
-      const end = backtickSubstitution(start)
-      if (end !== null) return end
+      const end = scanShellBacktickEnd(command, start)
+      if (end >= 0) {
+        append(command.slice(start, end + 1), true)
+        return end
+      }
     }
     return null
   }
@@ -312,14 +282,14 @@ function scanShellBacktickEnd(command: string, openIndex: number): number {
 function unquotedHeredocOf(
   word: string,
   quoted: readonly boolean[],
-): { readonly delimiter: string; readonly stripTabs: boolean; readonly quoted: boolean } | null {
+): { readonly delimiter: string; readonly stripTabs: boolean } | null {
   for (let index = 0; index + 1 < word.length; index += 1) {
     if (word[index] !== '<' || word[index + 1] !== '<' || quoted[index] || quoted[index + 1]) continue
     if (word[index + 2] === '<') { index += 2; continue }
     let cursor = index + 2
     let stripTabs = false
     if (word[cursor] === '-') { stripTabs = true; cursor += 1 }
-    return { delimiter: word.slice(cursor), stripTabs, quoted: quoted.slice(cursor).some(Boolean) }
+    return { delimiter: word.slice(cursor), stripTabs }
   }
   return null
 }
@@ -1000,18 +970,6 @@ function appendStatementTargets(
     if (out !== null) targets.push(resolve(out))
     return
   }
-  if (head === 'curl') {
-    appendOutputFlagTargets(args, ['-o', '--output'], resolve, targets)
-    return
-  }
-  if (head === 'wget' || head === 'wget2') {
-    appendOutputFlagTargets(args, ['-O', '--output-document'], resolve, targets)
-    return
-  }
-  if (head === 'find') {
-    appendFindDeleteTargets(args, resolve, targets, unresolved)
-    return
-  }
   if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
     const out = tarCreateFile(args)
     if (out !== null) targets.push(resolve(out))
@@ -1035,95 +993,11 @@ function appendStatementTargets(
     }
     return
   }
-  if (AWK_SCRIPT_HEADS.has(head)) {
-    appendAwkProgramTargets(args, command, resolve, targets)
-    return
-  }
   if (WRITER_HEADS.has(head)) {
     for (const operand of operands) targets.push(resolve(operand))
   }
 }
 
-/** `curl -o FILE` / `wget -O FILE` style output flags. */
-function appendOutputFlagTargets(
-  args: readonly string[],
-  flags: readonly string[],
-  resolve: (raw: string) => string,
-  targets: string[],
-): void {
-  const short = flags.find(flag => flag.startsWith('-') && !flag.startsWith('--'))?.slice(1) ?? ''
-  for (let index = 0; index < args.length; index += 1) {
-    const arg = args[index] ?? ''
-    const exact = flags.find(flag => arg === flag)
-    if (exact !== undefined) {
-      const value = args[index + 1]
-      if (value !== undefined) targets.push(resolve(value))
-      index += 1
-      continue
-    }
-    const long = flags.find(flag => flag.startsWith('--') && arg.startsWith(`${flag}=`))
-    if (long !== undefined) {
-      targets.push(resolve(arg.slice(long.length + 1)))
-      continue
-    }
-    if (short !== '' && /^-[A-Za-z]+/.test(arg) && arg.includes(short)) {
-      // A bundled short flag (`curl -sSo FILE`, `wget -qO FILE`) still consumes
-      // the value after the option letter.
-      const at = arg.indexOf(short)
-      const inline = arg.slice(at + 1)
-      if (inline !== '') targets.push(resolve(inline))
-      else if (args[index + 1] !== undefined) {
-        targets.push(resolve(args[index + 1] ?? ''))
-        index += 1
-      }
-    }
-  }
-}
-
-/** `find ROOT -name NAME -delete` targets a literal file under ROOT. */
-function appendFindDeleteTargets(
-  args: readonly string[],
-  resolve: (raw: string) => string,
-  targets: string[],
-  unresolved: string[],
-): void {
-  if (!args.includes('-delete')) return
-  let cursor = 0
-  // Skip leading find options (`-L`, `-H`, `-P`) before the root operands.
-  while (cursor < args.length) {
-    const arg = args[cursor] ?? ''
-    if (arg === '' || arg === '!' || arg === '(' || arg === ')') break
-    if (!arg.startsWith('-')) break
-    cursor += 1
-  }
-  const roots: string[] = []
-  for (; cursor < args.length; cursor += 1) {
-    const arg = args[cursor] ?? ''
-    if (arg === '' || arg.startsWith('-') || arg === '!' || arg === '(' || arg === ')') break
-    roots.push(arg)
-  }
-  const nameIndex = args.findIndex(arg => arg === '-name' || arg === '-iname')
-  const name = nameIndex >= 0 ? args[nameIndex + 1] : undefined
-  if (name === undefined || name === '' || /[*?[]/.test(name)) {
-    unresolved.push('<find-delete>')
-    return
-  }
-  for (const root of roots) targets.push(resolve(path.posix.join(root, name)))
-}
-
-/** An inline awk program's `print > "file"` / `system(...)` targets. */
-function appendAwkProgramTargets(
-  args: readonly string[],
-  command: string,
-  resolve: (raw: string) => string,
-  targets: string[],
-): void {
-  if (!/(?:print|printf)\b[^\n]*(?:>>?|\|)|\bsystem\s*\(|\|\s*getline/i.test(args.join(' '))) return
-  for (const fragment of rawQuotedFragments(command)) {
-    for (const literal of quotedPathLiterals(fragment)) targets.push(resolve(literal))
-  }
-}
-
 function sortOutputTargets(args: readonly string[]): string[] {
   const out: string[] = []
   for (let i = 0; i < args.length; i += 1) {
@@ -1216,7 +1090,7 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
   const vars = new Map<string, string>()
   const expand = (text: string): string => expandShellWord(text, vars)
   const resolve = (raw: string): string => {
-    const target = expandHome(expand(raw))
+    const target = expand(raw)
     return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
   }
   // Subshell `(...)` scopes directory changes; fail closed on any subshell
@@ -1227,54 +1101,24 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
   if (hasSubshellCd) {
     unresolved.push('<subshell-cd>')
   }
-  const heredocParts = shellHeredocParts(command)
-  const heredocCounts = new Map<number, number>()
-  const substitutionsByStatement = new Map<number, string[]>()
-  const statements = shellStatements(
-    command,
-    (_part, statementIndex) => {
-      heredocCounts.set(statementIndex, (heredocCounts.get(statementIndex) ?? 0) + 1)
-    },
-    (body, statementIndex) => {
-      if (body === '') return
-      const list = substitutionsByStatement.get(statementIndex) ?? []
-      list.push(body)
-      substitutionsByStatement.set(statementIndex, list)
-    },
-  )
+  // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
+  // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
+  const heredocBodies = shellHeredocBodies(command)
   let heredocIdx = 0
+  for (const body of heredocBodies) {
+    if (!WRITE_PRIMITIVE.test(body)) continue
+    for (const literal of quotedPathLiterals(body)) targets.push(resolve(literal))
+  }
   // `ls <path> | xargs -I{} tee {}`: the path reaches the writer on stdin, so a
   // consumer stage adopts the paths named to its left (BUG-751).
   for (const stage of pipelineConsumers(command)) {
     for (const literal of stage.sources) targets.push(resolve(literal))
   }
-  for (const [statementIndex, statement] of statements.entries()) {
+  for (const statement of shellStatements(command)) {
     recordShellAssignments(statement, vars, expand)
-    // The tokenizer reports the substitution bodies it actually saw, indexed by
-    // statement — quote state and `cd dir && echo $(…)` cwd both stay exact.
-    for (const body of substitutionsByStatement.get(statementIndex) ?? []) {
-      const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
-      targets.push(...nested.targets)
-      unresolved.push(...nested.unresolved)
-    }
-    const stmtHeredocs = heredocCounts.get(statementIndex) ?? 0
-    const stmtParts = heredocParts.slice(heredocIdx, heredocIdx + stmtHeredocs)
-    const stmtBodies = stmtParts.map(part => part.body)
+    const stmtHeredocs = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
+    const stmtBodies = stmtHeredocs > 0 ? heredocBodies.slice(heredocIdx, heredocIdx + stmtHeredocs) : []
     heredocIdx += stmtHeredocs
-    for (const part of stmtParts) {
-      // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
-      // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
-      if (WRITE_PRIMITIVE.test(part.body)) {
-        for (const literal of quotedPathLiterals(part.body)) targets.push(resolve(literal))
-      }
-      if (!part.quoted) {
-        for (const body of shellHeredocSubstitutions(part.body)) {
-          const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
-          targets.push(...nested.targets)
-          unresolved.push(...nested.unresolved)
-        }
-      }
-    }
     // Every redirect target is a write (including on `cd . > out`); a `<` source is a read.
     for (const target of redirectTargets(statement)) targets.push(resolve(target))
     const { head, args } = unwrapStatementHead(statement)
@@ -1857,22 +1701,32 @@ export function sedWriteTarget(args: readonly string[], words: readonly string[]
   return sedWriteTargets(args, words)[0] ?? null
 }
 
+const HEREDOC_MARKER = /<<-?\s*(?:'([^'\n]*)'|"([^"\n]*)"|\\([A-Za-z_][A-Za-z0-9_]*)|([A-Za-z_][A-Za-z0-9_]*))/g
+
 export interface ShellHeredocPart {
   readonly body: string
   /** True when the delimiter was quoted or escaped: bash expands nothing in the body. */
   readonly quoted: boolean
 }
 
-/**
- * Every heredoc body in one command, with whether bash expands it.
- *
- * The bodies come from the same tokenizer `shellStatements` uses, so comments,
- * quotes, ANSI-C delimiters (`$'EOF'`), `<<-` tab stripping and delimiter
- * matching agree with the command the shell will actually run.
- */
+/** Every heredoc body in one command, with whether bash expands it. */
 export function shellHeredocParts(command: string): ShellHeredocPart[] {
   const parts: ShellHeredocPart[] = []
-  shellStatements(command, part => parts.push(part))
+  const lines = command.split('\n')
+  for (let index = 0; index < lines.length; index += 1) {
+    const line = lines[index] ?? ''
+    HEREDOC_MARKER.lastIndex = 0
+    const marker = HEREDOC_MARKER.exec(line)
+    const delimiter = marker?.[1] ?? marker?.[2] ?? marker?.[3] ?? marker?.[4]
+    if (delimiter === undefined) continue
+    const quoted = marker?.[4] === undefined
+    const body: string[] = []
+    for (index += 1; index < lines.length; index += 1) {
+      if ((lines[index] ?? '').trim() === delimiter) break
+      body.push(lines[index] ?? '')
+    }
+    parts.push({ body: body.join('\n'), quoted })
+  }
   return parts
 }
 
@@ -1911,56 +1765,6 @@ export function shellHeredocSubstitutions(body: string): string[] {
   return out
 }
 
-/**
- * Command-substitution bodies embedded in shell code (`$(...)`, backticks and
- * process substitution). Quotes are honoured: a `$(` inside single quotes is
- * literal, inside double quotes it runs.
- */
-export function shellSubstitutionBodies(command: string): string[] {
-  const bodies: string[] = []
-  let quote = ''
-  for (let index = 0; index < command.length; index += 1) {
-    const char = command[index] ?? ''
-    if (quote === "'") {
-      if (char === "'") quote = ''
-      continue
-    }
-    if (quote === '' && char === '$' && command[index + 1] === "'") {
-      const end = ansiCQuoteEnd(command, index)
-      if (end >= 0) {
-        index = end
-        continue
-      }
-    }
-    if (char === '\\' && index + 1 < command.length) {
-      index += 1
-      continue
-    }
-    if (char === '"' || (char === "'" && quote === '')) {
-      quote = quote === char ? '' : (quote === '' ? char : quote)
-      continue
-    }
-    if ((char === '$' || char === '<' || char === '>') && command[index + 1] === '(') {
-      const end = scanShellParenEnd(command, index + 1)
-      if (end >= 0) {
-        const body = command.slice(index + 2, end).trim()
-        if (body !== '') bodies.push(body)
-        index = end
-        continue
-      }
-    }
-    if (char === '`') {
-      const end = scanShellBacktickEnd(command, index)
-      if (end >= 0) {
-        const body = command.slice(index + 1, end).trim()
-        if (body !== '') bodies.push(body)
-        index = end
-      }
-    }
-  }
-  return bodies
-}
-
 /** Path-shaped string literals in one script body. */
 function quotedPathLiterals(text: string): string[] {
   const out: string[] = []
@@ -1971,35 +1775,6 @@ function quotedPathLiterals(text: string): string[] {
   return out
 }
 
-/** The contents of every single/double quoted fragment in raw shell text. */
-function rawQuotedFragments(text: string): string[] {
-  const out: string[] = []
-  let index = 0
-  while (index < text.length) {
-    const char = text[index] ?? ''
-    if (char !== "'" && char !== '"') {
-      index += 1
-      continue
-    }
-    let cursor = index + 1
-    let value = ''
-    while (cursor < text.length) {
-      const next = text[cursor] ?? ''
-      if (char === '"' && next === '\\' && cursor + 1 < text.length) {
-        value += text[cursor + 1] ?? ''
-        cursor += 2
-        continue
-      }
-      if (next === char) break
-      value += next
-      cursor += 1
-    }
-    out.push(value)
-    index = cursor + 1
-  }
-  return out
-}
-
 /** A stage that consumes stdin destructively, plus the paths named to its left. */
 function pipelineConsumers(command: string): Array<{ readonly sources: string[] }> {
   const parts = command.split('\n').flatMap(line => line.split(/(?<!\|)\|(?!\|)/))
diff --git b/packages/bizsim-pack/src/lib/workspace.ts a/packages/bizsim-pack/src/lib/workspace.ts
index bb581567..0ca4305d 100644
--- b/packages/bizsim-pack/src/lib/workspace.ts
+++ a/packages/bizsim-pack/src/lib/workspace.ts
@@ -200,9 +200,7 @@ export function resolveTarget({
     if (fs.existsSync(path.join(resolved, 'state.json'))) {
       return { kind: 'run', run: resolved, runSet: path.dirname(resolved), source }
     }
-    if (qualifiesAsRunSet(resolved) && !qualifiesAsWorkspace(resolved)) {
-      return { kind: 'runSet', runSet: resolved, source }
-    }
+    if (qualifiesAsRunSet(resolved)) return { kind: 'runSet', runSet: resolved, source }
     return { kind: 'workspace', workspace: resolved, runSet: runSetDir(resolved), source }
   }
 
```

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`
- `packages/bizsim-pack/src/cockpit/routes.ts`
- 来源：Round 8 shell-egress hunter（BUG-1064 的 residual input channel）。
- 回归: `tests/hitl/round8-shell-guard.spec.ts`
