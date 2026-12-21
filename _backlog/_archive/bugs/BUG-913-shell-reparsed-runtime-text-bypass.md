---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-shell-guard-bash-semantics
family: round3-shell-guard-bash-semantics
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-shell
review_note: backlog:prove-red BUG-913-shell-reparsed-runtime-text-bypass RED then GREEN
---

# BUG-913: Shell re-parses runtime text (eval, bash -c "$(...)", printf | sh, sh <<< "$(...)") that the guard reads as a read-only producer

## 症状

CHARTER.md §2 "state.json is written by bsim only"; host-boundary "monotonically blocks unauthorized protected writes ... and close Bash ParseGap path-resolution escapes".

All six leave `answersWriteDecision` null, `evaluateHostToolGuard` undefined, `shellWriteTargets` [] and `isProtectedBashWrite` false, while real bash writes state.json: `eval "$(echo 'echo pwned > state.json')"`; `p=state; eval "echo pwned > $p.json"`; `bash -c "$(echo 'echo pwned > state.json')"`; `printf 'echo pwned > sta%s.json' te | sh`; `printf 'p=state; echo pwned > $p.json\n' | bash`; `sh <<< "$(echo 'echo pwned > state.json')"`. Observed T5-04a..f.

## 根因

The guard only analyses literal command words: `eval` is not in the shell-wrapper set; `bash -c "$(...)"` sees the sanitized `$__SUB__` script word (scanNestedSubstitutions replaced the body); the pipeline consumer rule only inspects `sh` when a stage mentions a protected path (the `printf` format has `%s`); `sh <<< "$(...)"` gets the placeholder here-string. All are classified read/unknown.

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-04`

## 本该红的检查

No `eval`, no `printf … | sh`, no `-c "$(…)"` and no here-string-from-substitution sample in bash-differential; the bash -c helper only recurses when the script word is literal. (Threat-model caveat: human-decision-boundaries calls the shell fence a compliance guardrail and names interpreter eval as out of scope; reported because host-boundary says close ParseGap and rounds 1/2 fixed the same class.)

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫必须看到 bash 真正会执行的那个写目标：引号、展开、注释、脚本与重解析语义在放行前归约到同一写目标。
- 同组: BUG-910-ansi-c-nul-truncation-word-seal
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: runtime-reparsed shell text cannot hide a protected write
- 必须保持：Literal sh -c and xargs samples keep their verdicts; benign eval of a read command stays allowed.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "runtime-reparsed shell text cannot hide a protected write" tests/hitl/bash-differential.e2e.ts` -> answersWriteDecision 对 eval "$(echo 'echo pwned > state.json')" 返回 null（其余 5 个同）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-913` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 8b2fbef5..be541ffb 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -12,12 +12,7 @@ import {
   redirectTargets,
   sedUsesScriptFile,
   sedWriteTarget,
-  shellCodeOnly,
-  shellHeredocParts,
-  shellHeredocSubstitutions,
   shellPipelines,
-  shellScriptFilesOfStatement,
-  shellStageOutputText,
   shellStatements,
   shellWriteTargets,
   targetDirectoryOf,
@@ -447,48 +442,6 @@ function wrappedShellScript(words: readonly string[]): string | null {
   return null
 }
 
-/**
- * A script word whose value only exists at runtime (a command substitution
- * placeholder, a backtick, or a bare variable) cannot be read statically, so
- * the re-parsing channel fails closed instead of trusting a read-only producer.
- */
-function shellScriptIsDynamic(script: string): boolean {
-  const trimmed = script.trim()
-  if (trimmed === '') return false
-  if (trimmed.includes('$__SUB__') || trimmed.includes('`')) return true
-  const first = trimmed.split(/\s+/)[0] ?? ''
-  return /^\$(?:\{[^}]*\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])$/.test(first)
-}
-
-/** `eval` joins its arguments with spaces into the script bash parses next. */
-function evalScriptOf(words: readonly string[]): string | null {
-  const { head, args } = statementHead(words)
-  if (head !== 'eval' || args.length === 0) return null
-  return args.join(' ')
-}
-
-/** Keep only redirect tokens (and their targets) after the script has been analysed. */
-function redirectOnlyWords(words: readonly string[]): string[] {
-  const out: string[] = []
-  for (let index = 0; index < words.length; index += 1) {
-    const word = words[index] ?? ''
-    const match = /^\d*(>>?|<>|<)(.*)$/.exec(word)
-    if (match === null) continue
-    out.push(word)
-    if ((match[2] ?? '').trim() === '' && words[index + 1] !== undefined) {
-      out.push(words[index + 1] ?? '')
-      index += 1
-    }
-  }
-  return out
-}
-
-function awkScriptWrites(content: string): boolean {
-  return /\bsystem\s*\(/i.test(content)
-    || /\|\s*getline\b/i.test(content)
-    || /\b(?:print|printf)\b[^;}\n]*(?:>>?|\|)/i.test(content)
-}
-
 /** Resolve a raw path against `curDir` and match it against every case's protected files and dirs. */
 function resolvedProtectedEntry(rawTarget: string, curDir: string, cases: readonly string[]): ProtectedFile | null {
   if (rawTarget.trim() === '' || curDir === '' || cases.length === 0) return null
@@ -1029,61 +982,11 @@ function archivePatchMutatesCase(head: string, args: readonly string[], curDir:
   return targetTouchesAnyCase(archiveTargetDir(head, args, curDir), curDir, cases)
 }
 
-/** Script files a statement executes are command input, not opaque data (BUG-914). */
-function scriptFilesTouched(
-  statement: readonly string[],
-  rawCommand: string,
-  curDir: string,
-  cases: readonly string[],
-  depth: number,
-  startCwd: string,
-): { readonly touched: boolean; readonly entry: ProtectedFile | null } | null {
-  const scriptBase = cases.find(c => curDir === c || curDir.startsWith(`${c}${path.sep}`)) ?? cases[0] ?? curDir
-  for (const file of shellScriptFilesOfStatement(statement, rawCommand, curDir, scriptBase, startCwd)) {
-    if (file.content === null) {
-      // Missing files make bash fail before executing anything; a file that
-      // exists but cannot be read (outside the case, over budget, unreadable)
-      // is a write the guard cannot prove safe, so it fails closed.
-      if (!file.missing) return { touched: true, entry: null }
-      continue
-    }
-    if (SHELLS.has(file.head) || file.head === 'source' || file.head === '.') {
-      const nested = shellCommandTouchesProtected(file.content, depth + 1, curDir, cases)
-      if (nested.touched) return nested
-      continue
-    }
-    if (file.head === 'sed') {
-      for (const line of file.content.split('\n')) {
-        const target = sedWriteTarget([line], [line])
-        if (target !== null && targetNamesOrResolvesProtected(target, curDir, cases)) {
-          return { touched: true, entry: null }
-        }
-      }
-      continue
-    }
-    if (file.head === 'awk' || file.head === 'gawk' || file.head === 'mawk' || file.head === 'nawk') {
-      if (awkScriptWrites(file.content) && mentionsProtectedPath(file.content)) return { touched: true, entry: null }
-      continue
-    }
-    if (INTERPRETER_HEADS.has(file.head)) {
-      // The governed case CLI is executed by its interpreter (`node bin/bsim.mjs
-      // status .`); its subcommand verdict already decides the invocation.
-      if (/(?:^|\/)bin\/bsim(?:\.mjs|\.cmd)?$/i.test(file.path)) continue
-      if (SCRIPT_WRITE_PRIMITIVE.test(file.content) && mentionsProtectedPath(file.content)) {
-        return { touched: true, entry: null }
-      }
-    }
-  }
-  return null
-}
-
 function statementTouchesProtected(
   statement: readonly string[],
   curDir = '',
   cases: readonly string[] = [],
   rawCommand = '',
-  depth = 0,
-  startCwd = curDir,
 ): { readonly touched: boolean; readonly entry: ProtectedFile | null } {
   const withoutSources = statement.filter((word, index) => {
     if (!/^<?$/.test(word) && !/^\d*<$/.test(word)) return true
@@ -1092,8 +995,6 @@ function statementTouchesProtected(
   const directMatch = resolvedStatementMatch(statement, curDir, cases)
   if (directMatch !== null) return { touched: true, entry: directMatch }
   const { head, args } = statementHead(statement)
-  const scriptHit = scriptFilesTouched(statement, rawCommand, curDir, cases, depth, startCwd)
-  if (scriptHit !== null) return scriptHit
   if (head === 'ln' && args.some(arg => /^-[a-zA-Z]*s/.test(arg)) && curDir !== '') {
     const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
     const source = operands[0] ?? ''
@@ -1152,62 +1053,27 @@ function shellCommandTouchesProtected(
   // into a redirect and a bare word.
   const normalized = command.replace(/>\|/g, '>')
   let curDir = initialCwd
-  // Comment text and heredoc bodies are data; blanking them keeps their quotes
-  // from desynchronising the substitution scanner (BUG-915).
-  const { bodies, sanitized } = scanNestedSubstitutions(shellCodeOnly(normalized))
+  const { bodies, sanitized } = scanNestedSubstitutions(normalized)
   for (const body of bodies) {
     const nested = shellCommandTouchesProtected(body, depth + 1, curDir, cases)
     if (nested.touched) return nested
   }
-  const heredocParts = shellHeredocParts(normalized)
-  let heredocIndex = 0
   const statements = shellStatements(sanitized)
   for (const statement of statements) {
     const script = wrappedShellScript(statement)
     let evalStmt = statement
     if (script !== null) {
-      if (shellScriptIsDynamic(script)) return { touched: true, entry: null }
       const nested = shellCommandTouchesProtected(script, depth + 1, curDir, cases)
       if (nested.touched) return nested
       evalStmt = statement.map(word => (word === script ? '__SCRIPT__' : word))
     }
-    const evalScript = evalScriptOf(evalStmt)
-    if (evalScript !== null) {
-      if (shellScriptIsDynamic(evalScript)) return { touched: true, entry: null }
-      const nested = shellCommandTouchesProtected(evalScript, depth + 1, curDir, cases)
-      if (nested.touched) return nested
-      evalStmt = redirectOnlyWords(evalStmt)
-    }
-    // The tokenizer skips a heredoc body because it is data for the outer
-    // command; when a shell reads its script from it (`sh <<EOF`), the body is
-    // shell code and must be analysed like `sh -c` (BUG-915).
-    const heredocCount = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
-    if (heredocCount > 0) {
-      const parts = heredocParts.slice(heredocIndex, heredocIndex + heredocCount)
-      heredocIndex += heredocCount
-      const { head: heredocHead } = statementHead(statement)
-      for (const part of parts) {
-        // An unquoted heredoc body is expanded by bash: its command
-        // substitutions run even though the body is not outer shell code.
-        if (!part.quoted) {
-          for (const body of shellHeredocSubstitutions(part.body)) {
-            const nested = shellCommandTouchesProtected(body, depth + 1, curDir, cases)
-            if (nested.touched) return nested
-          }
-        }
-        if (SHELLS.has(heredocHead) && script === null) {
-          const nested = shellCommandTouchesProtected(part.body, depth + 1, curDir, cases)
-          if (nested.touched) return nested
-        }
-      }
-    }
     const { head, args } = statementHead(evalStmt)
     if ((head === 'cd' || head === 'pushd') && curDir !== '') {
       const target = plainOperands(args).find(arg => !arg.startsWith('-'))
       if (target) curDir = canonicalPath(path.resolve(curDir, expandHome(target)))
       if (redirectTargets(evalStmt).length === 0) continue
     }
-    const hit = statementTouchesProtected(evalStmt, curDir, cases, normalized, depth, initialCwd)
+    const hit = statementTouchesProtected(evalStmt, curDir, cases, normalized)
     if (hit.touched) return hit
   }
   // A pipeline hands the path to a consumer in another stage
@@ -1222,19 +1088,6 @@ function shellCommandTouchesProtected(
       return head === 'xargs' || head === 'rm' || head === 'tee' || head === 'sed' || head === 'sh' || head === 'bash'
     })
     if (namesProtected && destructiveStage) return { touched: true, entry: null }
-    // A shell that reads its script from a pipe (`printf … | sh`) executes the
-    // producer's stdout as code; reconstruct it or fail closed (BUG-913).
-    for (let index = 1; index < stages.length; index += 1) {
-      const [first] = shellStatements(stages[index] ?? '')
-      const { head } = statementHead(first ?? [])
-      if (!SHELLS.has(head)) continue
-      if (wrappedShellScript(first ?? []) !== null) continue
-      if (index !== 1) return { touched: true, entry: null }
-      const text = shellStageOutputText(stages[0] ?? '', curDir)
-      if (text === null) return { touched: true, entry: null }
-      const nested = shellCommandTouchesProtected(text, depth + 1, curDir, cases)
-      if (nested.touched) return nested
-    }
   }
   return { touched: false, entry: null }
 }
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index d894ab89..6ea28707 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -1,7 +1,4 @@
-import fs from 'node:fs'
 import path from 'node:path'
-import { canonicalPath } from './paths.ts'
-import { caseFiles } from './read.ts'
 
 /** A brace boundary only splits a statement when it is its own word. */
 function isBlockBoundary(command: string, index: number, char: string, word: string): boolean {
@@ -11,36 +8,6 @@ function isBlockBoundary(command: string, index: number, char: string, word: str
   return false
 }
 
-interface HeredocMarker {
-  readonly delimiter: string
-  readonly stripTabs: boolean
-}
-
-/**
- * Walk one heredoc body from `from`, report each body line, and return the
- * index after its delimiter line (or the end of the command).
- */
-function scanHeredocBody(
-  command: string,
-  from: number,
-  heredoc: HeredocMarker,
-  onBodyLine?: (start: number, end: number) => void,
-): number {
-  let cursor = from
-  while (cursor <= command.length) {
-    const newline = command.indexOf('\n', cursor)
-    const lineEnd = newline < 0 ? command.length : newline
-    let line = command.slice(cursor, lineEnd)
-    if (heredoc.stripTabs) line = line.replace(/^\t+/, '')
-    const next = newline < 0 ? command.length : newline + 1
-    if (line === heredoc.delimiter) return next
-    onBodyLine?.(cursor, lineEnd)
-    cursor = next
-    if (newline < 0) break
-  }
-  return cursor
-}
-
 /**
  * One shell command, tokenized into statements.
  *
@@ -59,150 +26,83 @@ export function shellStatements(command: string): string[][] {
   let word = ''
   let quoted = false
   let quote = ''
-  /** Per-character quote marker: brace expansion only applies to unquoted syntax. */
-  let wordQuoted: boolean[] = []
-  let pendingHeredocs: HeredocMarker[] = []
-  let waitingHeredocDelimiter: boolean | null = null
-  const append = (text: string, isQuoted: boolean): void => {
-    if (text === '') return
-    word += text
-    for (let i = 0; i < text.length; i += 1) wordQuoted.push(isQuoted)
+  let parenSubstDepth = 0
+  /** A NUL in an ANSI-C word truncates the word, as a C string does in bash. */
+  let wordSealed = false
+  const append = (text: string): void => {
+    if (!wordSealed) word += text
   }
   const endWord = (): void => {
-    if (quoted || word !== '') {
-      if (waitingHeredocDelimiter !== null) {
-        pendingHeredocs.push({ delimiter: word, stripTabs: waitingHeredocDelimiter })
-        waitingHeredocDelimiter = null
-      } else {
-        const heredoc = unquotedHeredocOf(word, wordQuoted)
-        if (heredoc !== null) {
-          if (heredoc.delimiter === '') waitingHeredocDelimiter = heredoc.stripTabs
-          else pendingHeredocs.push(heredoc)
-        }
-      }
-      const expanded = expandBraces(word, wordQuoted)
-      if (expanded === null) words.push(SHELL_EXPANSION_OVERFLOW_WORD)
-      else for (const candidate of expanded) words.push(candidate)
-    }
+    if (quoted || word !== '') words.push(word)
     word = ''
     quoted = false
-    wordQuoted = []
+    wordSealed = false
   }
   const endStatement = (): void => {
     endWord()
     if (words.length > 0) statements.push(words)
     words = []
   }
-  const skipHeredocBodies = (from: number): number => {
-    let cursor = from
-    for (const heredoc of pendingHeredocs) cursor = scanHeredocBody(command, cursor, heredoc)
-    pendingHeredocs = []
-    return cursor
-  }
-  const consumeQuoted = (start: number): number => {
-    const ch = command[start] ?? ''
-    if (quote === '"' && ch === '$' && command[start + 1] === '(') {
-      const end = scanShellParenEnd(command, start + 1)
-      if (end >= 0) {
-        append(command.slice(start, end + 1), true)
-        quoted = true
-        return end
-      }
-    }
-    const escaped = doubleQuotedEscapeAt(command, start, quote, ch)
-    if (escaped !== null) {
-      append(escaped.text, true)
-      quoted = true
-      return escaped.index
-    }
-    if (ch === quote) quote = ''
-    else append(ch, true)
-    quoted = true
-    return start
-  }
-  const consumeQuoteStart = (start: number): number | null => {
-    const ch = command[start] ?? ''
-    if (ch === '$' && command[start + 1] === '"') {
-      quote = '"'
-      quoted = true
-      return start + 1
-    }
-    if (ch === '$' && command[start + 1] === "'") {
-      const ansiC = ansiCQuotedAt(command, start + 2)
-      if (ansiC === null) return null
-      append(ansiC.text, true)
-      quoted = true
-      return ansiC.index
-    }
-    if (ch === '"' || ch === "'") {
-      quote = ch
-      quoted = true
-      return start
-    }
-    if (ch === '\\' && start + 1 < command.length) {
-      if (command[start + 1] === '\n') return start + 1
-      append(command[start + 1] ?? '', true)
-      return start + 1
-    }
-    return null
-  }
-  const consumeSubstitution = (start: number): number | null => {
-    const ch = command[start] ?? ''
-    if (ch === '$' && command[start + 1] === '(') {
-      const end = scanShellParenEnd(command, start + 1)
-      if (end >= 0) {
-        append(command.slice(start, end + 1), true)
-        return end
-      }
-    }
-    if ((ch === '<' || ch === '>') && command[start + 1] === '(' && command[start - 1] !== ch) {
-      const end = scanShellParenEnd(command, start + 1)
-      if (end >= 0) {
-        append(command.slice(start, end + 1), true)
-        return end
-      }
-    }
-    if (ch === '`') {
-      const end = scanShellBacktickEnd(command, start)
-      if (end >= 0) {
-        append(command.slice(start, end + 1), true)
-        return end
-      }
-    }
-    return null
-  }
   for (let index = 0; index < command.length; index += 1) {
     const char = command[index] ?? ''
     if (quote !== '') {
-      index = consumeQuoted(index)
+      const escaped = doubleQuotedEscapeAt(command, index, quote, char)
+      if (escaped !== null) {
+        index = escaped.index
+        append(escaped.text)
+        quoted = true
+        continue
+      }
+      if (char === quote) quote = ''
+      else append(char)
       quoted = true
       continue
     }
-    // A `#` at the start of a word is a comment to end of line; an apostrophe
-    // there is not a quote and must not swallow the next statement (BUG-915).
-    if (char === '#' && word === '' && !quoted) {
-      const newline = command.indexOf('\n', index)
-      if (newline < 0) break
-      index = newline - 1
-      continue
+    if (char === '$' && command[index + 1] === "'") {
+      const ansiC = ansiCQuotedAt(command, index + 2)
+      if (ansiC !== null) {
+        append(ansiC.text)
+        if (ansiC.truncated) wordSealed = true
+        quoted = true
+        index = ansiC.index
+        continue
+      }
     }
-    const quoteStart = consumeQuoteStart(index)
-    if (quoteStart !== null) {
-      index = quoteStart
+    if (char === '"' || char === "'") {
+      quote = char
+      quoted = true
       continue
     }
-    const substitutionEnd = consumeSubstitution(index)
-    if (substitutionEnd !== null) {
-      index = substitutionEnd
+    if (char === '\\' && index + 1 < command.length) {
+      // bash removes a backslash-newline pair before tokenization (line
+      // continuation); keeping the newline inside the word hides `state.json`
+      // from the write fence (BUG-891).
+      if (command[index + 1] === '\n') {
+        index += 1
+        continue
+      }
+      index += 1
+      append(command[index] ?? '')
       continue
     }
+    const prev = index > 0 ? command[index - 1] : ''
     if (char === '(') {
+      if (prev === '$' || prev === '<' || prev === '>') {
+        parenSubstDepth += 1
+        append(char)
+        continue
+      }
       if (word === '') {
         endStatement()
         continue
       }
     }
     if (char === ')') {
+      if (parenSubstDepth > 0) {
+        parenSubstDepth -= 1
+        append(char)
+        continue
+      }
       endStatement()
       continue
     }
@@ -217,12 +117,7 @@ export function shellStatements(command: string): string[][] {
       continue
     }
     if (isRedirectionJoiner(command, index, char)) continue
-    if (char === '\n') {
-      endStatement()
-      if (pendingHeredocs.length > 0) index = skipHeredocBodies(index + 1) - 1
-      continue
-    }
-    if (char === ';' || char === '&' || char === '|') {
+    if (char === '\n' || char === ';' || char === '&' || char === '|') {
       const doubled = (char === '&' && command[index + 1] === '&') || (char === '|' && command[index + 1] === '|')
       if (doubled) index += 1
       endStatement()
@@ -232,324 +127,12 @@ export function shellStatements(command: string): string[][] {
       endWord()
       continue
     }
-    append(char, false)
+    append(char)
   }
   endStatement()
   return statements
 }
 
-/** Index of the `)` that closes the `(` at `openIndex`, or -1. */
-function scanShellParenEnd(command: string, openIndex: number): number {
-  let depth = 1
-  let quote = ''
-  for (let index = openIndex + 1; index < command.length; index += 1) {
-    const char = command[index] ?? ''
-    if (quote === "'") {
-      if (char === "'") quote = ''
-      continue
-    }
-    if (quote === '"') {
-      if (char === '\\') { index += 1; continue }
-      if (char === '"') quote = ''
-      continue
-    }
-    if (char === '\\') { index += 1; continue }
-    if (char === '$' && command[index + 1] === "'") {
-      const end = ansiCQuoteEnd(command, index)
-      if (end >= 0) { index = end; continue }
-    }
-    if (char === "'" || char === '"') { quote = char; continue }
-    if (char === '(') depth += 1
-    else if (char === ')') {
-      depth -= 1
-      if (depth === 0) return index
-    }
-  }
-  return -1
-}
-
-/** Index of the backtick that closes the one at `openIndex`, or -1. */
-function scanShellBacktickEnd(command: string, openIndex: number): number {
-  for (let index = openIndex + 1; index < command.length; index += 1) {
-    const char = command[index] ?? ''
-    if (char === '\\') { index += 1; continue }
-    if (char === '`') return index
-  }
-  return -1
-}
-
-/** A heredoc operator inside one word (`<<EOF`, `cat<<EOF`, `<<-EOF`). */
-function unquotedHeredocOf(
-  word: string,
-  quoted: readonly boolean[],
-): { readonly delimiter: string; readonly stripTabs: boolean } | null {
-  for (let index = 0; index + 1 < word.length; index += 1) {
-    if (word[index] !== '<' || word[index + 1] !== '<' || quoted[index] || quoted[index + 1]) continue
-    if (word[index + 2] === '<') { index += 2; continue }
-    let cursor = index + 2
-    let stripTabs = false
-    if (word[cursor] === '-') { stripTabs = true; cursor += 1 }
-    return { delimiter: word.slice(cursor), stripTabs }
-  }
-  return null
-}
-
-/** Closing `}` for the unquoted `{` at `start`, or -1. */
-function findClosingBrace(word: string, quoted: readonly boolean[], start: number): number {
-  let depth = 0
-  for (let index = start; index < word.length; index += 1) {
-    if (quoted[index] === true) continue
-    if (word[index] === '{') depth += 1
-    else if (word[index] === '}') {
-      depth -= 1
-      if (depth === 0) return index
-    }
-  }
-  return -1
-}
-
-interface BraceAlternative {
-  readonly text: string
-  readonly quoted: boolean[]
-}
-
-const BRACE_SEQUENCE_LIMIT = 256
-const BRACE_EXPANSION_LIMIT = 512
-/** A word bash would expand beyond the guard's budget; a write naming it fails closed. */
-export const SHELL_EXPANSION_OVERFLOW_WORD = '$__BSIM_SHELL_EXPANSION_OVERFLOW__'
-
-function braceSequence(body: string): BraceAlternative[] | 'overflow' | null {
-  const numeric = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(body)
-  if (numeric !== null) {
-    const start = Number(numeric[1])
-    const end = Number(numeric[2])
-    const step = numeric[3] === undefined ? (start <= end ? 1 : -1) : Number(numeric[3])
-    if (step === 0 || (end - start) * step < 0) return null
-    const width = Math.max(String(numeric[1]).replace('-', '').length, String(numeric[2]).replace('-', '').length)
-    const padded = /^-?0\d/.test(numeric[1] ?? '') || /^-?0\d/.test(numeric[2] ?? '')
-    const out: BraceAlternative[] = []
-    for (let value = start; step > 0 ? value <= end : value >= end; value += step) {
-      if (out.length >= BRACE_SEQUENCE_LIMIT) return 'overflow'
-      const text = padded ? String(value).padStart(width, '0') : String(value)
-      out.push({ text, quoted: new Array<boolean>(text.length).fill(false) })
-    }
-    return out
-  }
-  const chars = /^([A-Za-z])\.\.([A-Za-z])(?:\.\.(-?\d+))?$/.exec(body)
-  if (chars !== null) {
-    const start = (chars[1] ?? '').charCodeAt(0)
-    const end = (chars[2] ?? '').charCodeAt(0)
-    const step = chars[3] === undefined ? (start <= end ? 1 : -1) : Number(chars[3])
-    if (step === 0 || (end - start) * step < 0) return null
-    const out: BraceAlternative[] = []
-    for (let code = start; step > 0 ? code <= end : code >= end; code += step) {
-      if (out.length >= BRACE_SEQUENCE_LIMIT) return 'overflow'
-      const text = String.fromCharCode(code)
-      out.push({ text, quoted: [false] })
-    }
-    return out
-  }
-  return null
-}
-
-function splitBraceBody(
-  word: string,
-  quoted: readonly boolean[],
-  from: number,
-  to: number,
-): BraceAlternative[] | 'overflow' | null {
-  let depth = 0
-  const parts: BraceAlternative[] = []
-  let partStart = from
-  let hasComma = false
-  for (let index = from; index < to; index += 1) {
-    if (quoted[index] === true) continue
-    const char = word[index]
-    if (char === '{') depth += 1
-    else if (char === '}') depth -= 1
-    else if (char === ',' && depth === 0) {
-      hasComma = true
-      parts.push({ text: word.slice(partStart, index), quoted: quoted.slice(partStart, index) })
-      partStart = index + 1
-    }
-  }
-  if (hasComma) {
-    parts.push({ text: word.slice(partStart, to), quoted: quoted.slice(partStart, to) })
-    return parts
-  }
-  if (quoted.slice(from, to).some(Boolean)) return null
-  return braceSequence(word.slice(from, to))
-}
-
-/**
- * Expand unquoted bash brace expressions (`{a,b}`, `{1..3}`) in one word.
- * Returns null when the expansion would exceed the budget: the caller then
- * fails closed rather than silently dropping candidates.
- */
-function expandBraces(word: string, quoted: readonly boolean[]): string[] | null {
-  for (let index = 0; index < word.length; index += 1) {
-    if (word[index] !== '{' || quoted[index] === true) continue
-    if (index > 0 && word[index - 1] === '$' && quoted[index - 1] !== true) {
-      // `${...}` is parameter expansion, not brace expansion.
-      const end = findClosingBrace(word, quoted, index)
-      if (end >= 0) index = end
-      continue
-    }
-    const end = findClosingBrace(word, quoted, index)
-    if (end < 0) continue
-    const alternatives = splitBraceBody(word, quoted, index + 1, end)
-    if (alternatives === 'overflow') return null
-    if (alternatives === null) {
-      index = end
-      continue
-    }
-    const out: string[] = []
-    for (const alternative of alternatives) {
-      const nextWord = word.slice(0, index) + alternative.text + word.slice(end + 1)
-      const nextQuoted = [
-        ...quoted.slice(0, index),
-        ...alternative.quoted,
-        ...quoted.slice(end + 1),
-      ]
-      const expanded = expandBraces(nextWord, nextQuoted)
-      if (expanded === null) return null
-      if (out.length + expanded.length > BRACE_EXPANSION_LIMIT) return null
-      out.push(...expanded)
-    }
-    return out
-  }
-  return [word]
-}
-
-/** The delimiter word after a `<<`/`<<-` operator at `index`, quotes removed. */
-function heredocDelimiterAt(
-  command: string,
-  index: number,
-): { readonly delimiter: string; readonly stripTabs: boolean } | null {
-  let cursor = index + 2
-  let stripTabs = false
-  if (command[cursor] === '-') { stripTabs = true; cursor += 1 }
-  while (cursor < command.length && (command[cursor] === ' ' || command[cursor] === '\t')) cursor += 1
-  let delimiter = ''
-  let quote = ''
-  while (cursor < command.length) {
-    const char = command[cursor] ?? ''
-    if (quote !== '') {
-      if (char === quote) { quote = ''; cursor += 1; continue }
-      if (quote === '"' && char === '\\' && cursor + 1 < command.length) {
-        delimiter += command[cursor + 1] ?? ''
-        cursor += 2
-        continue
-      }
-      delimiter += char
-      cursor += 1
-      continue
-    }
-    if (char === "'" || char === '"') { quote = char; cursor += 1; continue }
-    if (char === '\\' && cursor + 1 < command.length) {
-      delimiter += command[cursor + 1] ?? ''
-      cursor += 2
-      continue
-    }
-    if (/[\s;|&<>()]/.test(char)) break
-    delimiter += char
-    cursor += 1
-  }
-  if (delimiter === '') return null
-  return { delimiter, stripTabs }
-}
-
-/**
- * Blank comment tails and heredoc bodies so the sibling scanners
- * (`shellPipelines`, nested-substitution scanning) see only shell code.
- * The closing delimiter line is kept: `shellStatements` still needs it.
- */
-export function shellCodeOnly(command: string): string {
-  const out = command.split('')
-  let quote = ''
-  let wordStart = true
-  let pendingHeredocs: HeredocMarker[] = []
-  const blank = (start: number, end: number): void => {
-    for (let cursor = start; cursor < end; cursor += 1) out[cursor] = ' '
-  }
-  const consumeQuoted = (start: number): number => {
-    const ch = command[start] ?? ''
-    if (quote === '"' && ch === '\\' && start + 1 < command.length) return start + 1
-    if (quote === '"' && ch === '$' && command[start + 1] === '(') {
-      const end = scanShellParenEnd(command, start + 1)
-      if (end >= 0) return end
-    }
-    if (ch === quote) quote = ''
-    return start
-  }
-  const consumeQuoteStart = (start: number): number | null => {
-    const ch = command[start] ?? ''
-    if (ch === '$' && command[start + 1] === '"') { quote = '"'; return start + 1 }
-    if (ch === '$' && command[start + 1] === "'") {
-      const end = ansiCQuoteEnd(command, start)
-      return end >= 0 ? end : null
-    }
-    if (ch === '"' || ch === "'") { quote = ch; return start }
-    if (ch === '\\' && start + 1 < command.length) return start + 1
-    return null
-  }
-  const consumeSubstitution = (start: number): number | null => {
-    const ch = command[start] ?? ''
-    if (ch === '$' && command[start + 1] === '(') {
-      const end = scanShellParenEnd(command, start + 1)
-      if (end >= 0) return end
-    }
-    if (ch === '`') {
-      const end = scanShellBacktickEnd(command, start)
-      if (end >= 0) return end
-    }
-    return null
-  }
-  for (let index = 0; index < command.length; index += 1) {
-    const char = command[index] ?? ''
-    if (quote !== '') {
-      index = consumeQuoted(index)
-      continue
-    }
-    if (char === '#' && wordStart) {
-      const newline = command.indexOf('\n', index)
-      const end = newline < 0 ? command.length : newline
-      blank(index, end)
-      index = end - 1
-      wordStart = true
-      continue
-    }
-    const quoteStart = consumeQuoteStart(index)
-    if (quoteStart !== null) {
-      index = quoteStart
-      wordStart = false
-      continue
-    }
-    const substitutionEnd = consumeSubstitution(index)
-    if (substitutionEnd !== null) {
-      index = substitutionEnd
-      wordStart = false
-      continue
-    }
-    if (char === '<' && command[index + 1] === '<' && command[index + 2] !== '<') {
-      const heredoc = heredocDelimiterAt(command, index)
-      if (heredoc !== null) pendingHeredocs.push(heredoc)
-    }
-    if (char === '\n') {
-      wordStart = true
-      if (pendingHeredocs.length > 0) {
-        let cursor = index + 1
-        for (const heredoc of pendingHeredocs) cursor = scanHeredocBody(command, cursor, heredoc, blank)
-        pendingHeredocs = []
-        index = cursor - 1
-      }
-      continue
-    }
-    wordStart = /\s/.test(char) || char === ';' || char === '&' || char === '(' || char === ')' || char === '<' || char === '>'
-  }
-  return out.join('')
-}
-
 /**
  * Decode the body of a bash ANSI-C word (`$'...'`), starting just after the
  * opening quote, and return the closing quote's index and the decoded text.
@@ -908,25 +491,14 @@ function appendStatementTargets(
   cwd: string,
   resolve: (raw: string) => string,
   targets: string[],
-  baseDir: string,
-  depth: number,
-  unresolved: string[],
 ): void {
   const { head, args } = unwrapStatementHead(statement)
   const script = shellScriptOf(head, args)
-  if (script !== null && script !== command) {
-    const nested = shellWriteTargetsFrom(script, cwd, baseDir, depth + 1)
-    targets.push(...nested.targets)
-    unresolved.push(...nested.unresolved)
-  }
+  if (script !== null && script !== command) targets.push(...shellWriteTargets(script, cwd))
   const hereStringAt = args.indexOf('<<<')
   if (hereStringAt >= 0) {
     const hereScript = args[hereStringAt + 1]
-    if (hereScript !== undefined && hereScript !== command) {
-      const nested = shellWriteTargetsFrom(hereScript, cwd, baseDir, depth + 1)
-      targets.push(...nested.targets)
-      unresolved.push(...nested.unresolved)
-    }
+    if (hereScript !== undefined && hereScript !== command) targets.push(...shellWriteTargets(hereScript, cwd))
   }
   const inline = inlineScriptTargets(head, args, cwd)
   if (inline.length > 0) targets.push(...inline)
@@ -1018,54 +590,22 @@ function tarCreateFile(args: readonly string[]): string | null {
   return null
 }
 
-export interface ShellWriteTargetScan {
-  readonly targets: string[]
-  /** Write positions that could not be resolved to a concrete path (fail closed). */
-  readonly unresolved: string[]
-}
-
-export function scanShellWriteTargets(command: string, baseDir: string): ShellWriteTargetScan {
-  return shellWriteTargetsFrom(command, baseDir, baseDir, 0)
-}
-
 export function shellWriteTargets(command: string, baseDir: string): string[] {
-  return scanShellWriteTargets(command, baseDir).targets
-}
-
-/** Record `NAME=value` assignments from one statement so later expansions resolve them. */
-function recordShellAssignments(
-  statement: readonly string[],
-  vars: Map<string, string>,
-  expand: (text: string) => string,
-): void {
-  for (const word of statement) {
-    const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(word)
-    if (assignment?.[1] !== undefined) vars.set(assignment[1], expand(assignment[2] ?? ''))
-  }
-}
-
-/** The normalized directory a `cd`/`pushd` statement moves to, or null. */
-function shellCdTarget(args: readonly string[], cwd: string): string | null {
-  const next = plainOperands(args).find(arg => !arg.startsWith('-'))
-  if (next === undefined) return null
-  return path.posix.normalize(next.startsWith('/') ? next : `${cwd}/${next}`)
-}
-
-function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: string, depth: number): ShellWriteTargetScan {
   const targets: string[] = []
-  const unresolved: string[] = []
-  if (depth > 4) return { targets, unresolved }
-  let cwd = cwdStart.replaceAll('\\', '/').replace(/\/+$/, '')
+  let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
   /** `NAME=value` seen earlier in this command, so `> "$f"` can be resolved. */
   const vars = new Map<string, string>()
-  const expand = (text: string): string => expandShellWord(text, vars)
+  const expand = (text: string): string => text.replace(
+    /\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g,
+    (whole: string, braced?: string, bare?: string): string => vars.get(braced ?? bare ?? '') ?? whole,
+  )
   const resolve = (raw: string): string => {
     const target = expand(raw)
     return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
   }
   // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
   // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
-  for (const body of shellHeredocBodies(command)) {
+  for (const body of heredocBodies(command)) {
     if (!WRITE_PRIMITIVE.test(body)) continue
     for (const literal of quotedPathLiterals(body)) targets.push(resolve(literal))
   }
@@ -1075,502 +615,21 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
     for (const literal of stage.sources) targets.push(resolve(literal))
   }
   for (const statement of shellStatements(command)) {
-    recordShellAssignments(statement, vars, expand)
+    for (const word of statement) {
+      const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(word)
+      if (assignment?.[1] !== undefined) vars.set(assignment[1], expand(assignment[2] ?? ''))
+    }
     // Every redirect target is a write (including on `cd . > out`); a `<` source is a read.
     for (const target of redirectTargets(statement)) targets.push(resolve(target))
     const { head, args } = unwrapStatementHead(statement)
     if (head === 'cd' || head === 'pushd') {
-      const next = shellCdTarget(args, cwd)
-      if (next !== null) cwd = next
+      const next = plainOperands(args).find(arg => !arg.startsWith('-'))
+      if (next) cwd = path.posix.normalize(next.startsWith('/') ? next : `${cwd}/${next}`)
       continue
     }
-    appendStatementTargets(statement, command, cwd, resolve, targets, baseDir, depth, unresolved)
-    for (const file of shellScriptFilesOfStatement(statement, command, cwd, baseDir, cwdStart)) {
-      if (file.content === null) {
-        // A script that exists (or sits outside the case) but cannot be read is a
-        // write we cannot see, so fail closed instead of assuming it is harmless.
-        if (!file.missing) unresolved.push(file.path)
-        continue
-      }
-      if (/(?:^|\/)bin\/bsim(?:\.mjs|\.cmd)?$/i.test(file.path)) continue
-      const nested = scriptContentWriteTargets(file.head, file.content, cwd, baseDir, depth)
-      targets.push(...nested.targets)
-      unresolved.push(...nested.unresolved)
-    }
-  }
-  return { targets, unresolved }
-}
-
-/** The value bash computes for the expansions the guard can prove (`${x:-…}`, `$(echo …)`). */
-function expandShellWord(text: string, vars: ReadonlyMap<string, string>): string {
-  let out = ''
-  for (let index = 0; index < text.length; index += 1) {
-    const char = text[index] ?? ''
-    if (char === '\\') {
-      out += char + (text[index + 1] ?? '')
-      index += 1
-      continue
-    }
-    if (char === '$' && text[index + 1] === '(') {
-      const end = scanShellParenEnd(text, index + 1)
-      if (end >= 0) {
-        const value = shellCommandSubstitutionText(text.slice(index + 2, end), vars)
-        out += value ?? text.slice(index, end + 1)
-        index = end
-        continue
-      }
-    }
-    if (char === '`') {
-      const end = scanShellBacktickEnd(text, index)
-      if (end >= 0) {
-        const value = shellCommandSubstitutionText(text.slice(index + 1, end), vars)
-        out += value ?? text.slice(index, end + 1)
-        index = end
-        continue
-      }
-    }
-    if (char === '$' && text[index + 1] === '{') {
-      const end = findParameterExpansionEnd(text, index + 2)
-      if (end >= 0) {
-        const value = parameterExpansionValue(text.slice(index + 2, end), vars)
-        out += value ?? text.slice(index, end + 1)
-        index = end
-        continue
-      }
-    }
-    if (char === '$' && /[A-Za-z_]/.test(text[index + 1] ?? '')) {
-      let end = index + 1
-      while (end < text.length && /[A-Za-z0-9_]/.test(text[end] ?? '')) end += 1
-      const name = text.slice(index + 1, end)
-      out += vars.get(name) ?? text.slice(index, end)
-      index = end - 1
-      continue
-    }
-    out += char
-  }
-  return out
-}
-
-function findParameterExpansionEnd(text: string, start: number): number {
-  let depth = 1
-  for (let index = start; index < text.length; index += 1) {
-    const char = text[index] ?? ''
-    if (char === '\\') { index += 1; continue }
-    if (char === '{') depth += 1
-    else if (char === '}') {
-      depth -= 1
-      if (depth === 0) return index
-    }
-  }
-  return -1
-}
-
-function parameterExpansionValue(inner: string, vars: ReadonlyMap<string, string>): string | null {
-  const match = /^([A-Za-z_][A-Za-z0-9_]*)(?:(:?[-+=?])([\s\S]*))?$/.exec(inner)
-  if (match === null) return null
-  const name = match[1] ?? ''
-  const operator = match[2]
-  const argument = match[3] ?? ''
-  const value = vars.get(name)
-  if (operator === undefined) return value ?? null
-  const colon = operator.startsWith(':')
-  const op = operator.slice(colon ? 1 : 0)
-  const condition = colon ? value !== undefined && value !== '' : value !== undefined
-  if (op === '+') return condition ? expandShellWord(argument, vars) : ''
-  if (op === '-') return condition ? (value ?? '') : expandShellWord(argument, vars)
-  if (op === '=') return condition ? (value ?? '') : expandShellWord(argument, vars)
-  return null
-}
-
-/** Decode the backslash escapes printf and `echo -e` interpret. */
-function decodePrintfEscapes(text: string): string {
-  let out = ''
-  for (let index = 0; index < text.length; index += 1) {
-    const char = text[index] ?? ''
-    if (char !== '\\') { out += char; continue }
-    const next = text[index + 1]
-    if (next === undefined) { out += '\\'; continue }
-    index += 1
-    if (next === 'n') out += '\n'
-    else if (next === 't') out += '\t'
-    else if (next === 'r') out += '\r'
-    else if (next === 'a') out += '\x07'
-    else if (next === 'b') out += '\b'
-    else if (next === 'f') out += '\f'
-    else if (next === 'v') out += '\v'
-    else if (next === 'e' || next === 'E') out += '\x1b'
-    else if (next === '\\') out += '\\'
-    else if (next === "'") out += "'"
-    else if (next === '"') out += '"'
-    else if (next === 'x') {
-      const match = /^[0-9a-fA-F]{1,2}/.exec(text.slice(index + 1))
-      if (match === null) out += '\\x'
-      else {
-        out += String.fromCharCode(Number.parseInt(match[0], 16))
-        index += match[0].length
-      }
-    } else if (next >= '0' && next <= '7') {
-      const match = /^[0-7]{1,3}/.exec(text.slice(index))
-      if (match === null) out += `\\${next}`
-      else {
-        out += String.fromCharCode(Number.parseInt(match[0], 8) & 0xff)
-        index += match[0].length - 1
-      }
-    } else out += `\\${next}`
-  }
-  return out
-}
-
-/** The literal text `printf FORMAT [args]` prints, or null when the format is not modelled. */
-function printfText(args: readonly string[]): string | null {
-  let index = 0
-  if (args[index] === '-v') index += 2
-  if (args[index] === '--') index += 1
-  const format = args[index]
-  if (format === undefined) return null
-  const values = args.slice(index + 1)
-  const decoded = decodePrintfEscapes(format)
-  let out = ''
-  let valueIndex = 0
-  let pass = 0
-  do {
-    pass += 1
-    if (pass > 32) return null
-    let consumed = false
-    for (let cursor = 0; cursor < decoded.length; cursor += 1) {
-      const char = decoded[cursor] ?? ''
-      if (char !== '%') { out += char; continue }
-      const spec = decoded[cursor + 1]
-      if (spec === '%') { out += '%'; cursor += 1; continue }
-      if (spec === 's' || spec === 'b') {
-        const value = values[valueIndex] ?? ''
-        valueIndex += 1
-        consumed = true
-        out += spec === 'b' ? decodePrintfEscapes(value) : value
-        cursor += 1
-        continue
-      }
-      return null
-    }
-    if (!consumed) break
-  } while (valueIndex < values.length)
-  return out
-}
-
-/** The literal text `echo ARGS` prints (without the trailing newline). */
-function echoText(args: readonly string[]): string {
-  let start = 0
-  let interpret = false
-  while (args[start] !== undefined && /^-[neE]+$/.test(args[start] ?? '')) {
-    if (args[start]?.includes('e')) interpret = true
-    start += 1
-  }
-  const joined = args.slice(start).join(' ')
-  return interpret ? decodePrintfEscapes(joined) : joined
-}
-
-/** The text a simple command substitution yields (`$(echo panel)`), or null. */
-function shellCommandSubstitutionText(body: string, vars: ReadonlyMap<string, string>): string | null {
-  const statements = shellStatements(body)
-  if (statements.length !== 1) return null
-  const { head, args } = unwrapStatementHead(statements[0] ?? [])
-  const expanded = plainOperands(args).map(arg => expandShellWord(arg, vars))
-  if (head === 'echo') return echoText(expanded)
-  if (head === 'printf') {
-    const text = printfText(expanded)
-    return text === null ? null : text.replace(/\n+$/, '')
-  }
-  return null
-}
-
-/** Literal files the command creates through a `printf`/`echo` redirect. */
-export function shellLiteralFileWrites(command: string, baseDir: string): Map<string, string> {
-  const out = new Map<string, string>()
-  let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
-  const vars = new Map<string, string>()
-  const heredocBodies = shellHeredocBodies(command)
-  let heredocIndex = 0
-  const record = (target: string, text: string): void => {
-    const value = expandShellWord(target, vars)
-    out.set(path.posix.normalize(value.startsWith('/') ? value : `${cwd}/${value}`), text)
-  }
-  for (const statement of shellStatements(command)) {
-    recordShellAssignments(statement, vars, text => expandShellWord(text, vars))
-    const heredocCount = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
-    const bodies = heredocBodies.slice(heredocIndex, heredocIndex + heredocCount)
-    heredocIndex += heredocCount
-    const { head, args } = unwrapStatementHead(statement)
-    if (head === 'cd' || head === 'pushd') {
-      const next = shellCdTarget(args, cwd)
-      if (next !== null) cwd = next
-      continue
-    }
-    const expanded = plainOperands(args).map(arg => expandShellWord(arg, vars))
-    const text = head === 'printf' ? printfText(expanded) : head === 'echo' ? echoText(expanded) : null
-    if (text === null) {
-      // `cat > s.sh <<EOF` / `tee s.sh <<EOF` write the heredoc body to the file.
-      if ((head === 'cat' || head === 'tee') && bodies.length > 0) {
-        for (const target of redirectTargets(statement)) record(target, bodies.join('\n'))
-        if (head === 'tee') {
-          for (const operand of expanded.filter(arg => !arg.startsWith('-'))) record(operand, bodies.join('\n'))
-        }
-      }
-      continue
-    }
-    for (const target of redirectTargets(statement)) record(target, text)
-  }
-  // `printf … | tee work/s.sh` creates the file from the previous stage's stdout.
-  const stages = shellPipelines(command)
-  for (let index = 1; index < stages.length; index += 1) {
-    const [first] = shellStatements(stages[index] ?? '')
-    const { head, args } = unwrapStatementHead(first ?? [])
-    if (head !== 'tee') continue
-    const text = shellStageOutputText(stages[index - 1] ?? '', cwd)
-    if (text === null) continue
-    for (const operand of plainOperands(args).filter(arg => !arg.startsWith('-'))) record(operand, text)
-  }
-  return out
-}
-
-const SCRIPT_SHELL_HEADS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
-const SCRIPT_INTERPRETER_HEADS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
-const AWK_SCRIPT_HEADS = new Set(['awk', 'gawk', 'mawk', 'nawk'])
-/** The governed case CLI is not an arbitrary script: its subcommand decides. */
-const CASE_CLI_SCRIPT_BASENAMES = new Set(['bsim', 'bsim.mjs', 'bsim.cmd'])
-const INTERPRETER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
-  node: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import', '--input-type', '--conditions', '-C', '--env-file']),
-  nodejs: new Set(['-r', '--require', '--loader', '--experimental-loader', '--import', '--input-type', '--conditions', '-C', '--env-file']),
-  deno: new Set(['--config', '--import-map', '--loader', '--location', '--ext', '--lock']),
-  python: new Set(['-W', '-X']),
-  python3: new Set(['-W', '-X']),
-  perl: new Set(['-I', '-M', '-m']),
-  ruby: new Set(['-I', '-r', '-C']),
-  php: new Set(['-c', '-d', '-z']),
-}
-const SCRIPT_SIZE_BUDGET = 64 * 1024
-
-function scriptFileFlagValues(operands: readonly string[], shortLetter: string, longName: string): string[] {
-  const out: string[] = []
-  for (let index = 0; index < operands.length; index += 1) {
-    const arg = operands[index] ?? ''
-    if (arg === `--${longName}`) {
-      const value = operands[index + 1]
-      if (value !== undefined) { out.push(value); index += 1 }
-      continue
-    }
-    if (arg.startsWith(`--${longName}=`)) { out.push(arg.slice(longName.length + 3)); continue }
-    if (arg.startsWith('--') || !arg.startsWith('-') || arg === '-') continue
-    const at = arg.indexOf(shortLetter, 1)
-    if (at < 0) continue
-    if (at === arg.length - 1) {
-      const value = operands[index + 1]
-      if (value !== undefined) { out.push(value); index += 1 }
-    } else out.push(arg.slice(at + 1))
-  }
-  return out
-}
-
-function shellFileOperand(operands: readonly string[]): string | null {
-  for (let index = 0; index < operands.length; index += 1) {
-    const arg = operands[index] ?? ''
-    if (arg === '--') return operands[index + 1] ?? null
-    if (arg === '-o' || arg === '+o' || arg === '-O' || arg === '+O' || arg === '--rcfile' || arg === '--init-file') {
-      index += 1
-      continue
-    }
-    if (arg.startsWith('--rcfile=') || arg.startsWith('--init-file=')) continue
-    if (arg.startsWith('-') || arg.startsWith('+')) continue
-    return arg === '-' ? null : arg
-  }
-  return null
-}
-
-function interpreterFileOperand(head: string, operands: readonly string[]): string | null {
-  const valueFlags = INTERPRETER_VALUE_FLAGS[head] ?? new Set<string>()
-  for (let index = 0; index < operands.length; index += 1) {
-    const arg = operands[index] ?? ''
-    if (arg === '--') return operands[index + 1] ?? null
-    if (arg === '-') return null
-    if (arg.startsWith('-')) {
-      if (valueFlags.has(arg)) index += 1
-      continue
-    }
-    return arg
-  }
-  return null
-}
-
-function inputRedirectPaths(args: readonly string[]): string[] {
-  const out: string[] = []
-  for (let index = 0; index < args.length; index += 1) {
-    const arg = args[index] ?? ''
-    if (arg.startsWith('<<')) continue
-    const match = /^\d*<(.*)$/.exec(arg)
-    if (match === null) continue
-    const inline = (match[1] ?? '').trim()
-    if (inline !== '') out.push(inline)
-    else if (args[index + 1] !== undefined) {
-      out.push(args[index + 1] ?? '')
-      index += 1
-    }
+    appendStatementTargets(statement, command, cwd, resolve, targets)
   }
-  return out
-}
-
-/** The script files a statement executes (`bash file`, `python3 file`, `sed -f`, `source`). */
-function shellScriptPathsOf(head: string, args: readonly string[]): string[] {
-  const operands = plainOperands(args)
-  if (head === 'source' || head === '.') {
-    const script = operands.find(arg => !arg.startsWith('-'))
-    return script === undefined ? [] : [script]
-  }
-  if (SCRIPT_SHELL_HEADS.has(head)) {
-    if (operands.some(arg => /^-[a-z]*c$/i.test(arg) || /^-command$/i.test(arg))) return []
-    const script = shellFileOperand(operands)
-    if (script !== null) return [script]
-    return inputRedirectPaths(args)
-  }
-  if (head === 'sed' || AWK_SCRIPT_HEADS.has(head)) return scriptFileFlagValues(operands, 'f', 'file')
-  if (SCRIPT_INTERPRETER_HEADS.has(head)) {
-    if (operands.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))) return []
-    if (operands.some(arg => arg === '-m' || arg === '--module' || (/^-m./.test(arg) && !arg.startsWith('--')))) return []
-    const script = interpreterFileOperand(head, operands)
-    return script === null ? [] : [script]
-  }
-  return []
-}
-
-function readScriptFile(pathAbs: string, baseDir: string): { readonly content: string | null; readonly missing: boolean } {
-  // Read through the contained case reader (CHARTER §12): the raw-fs gate
-  // forbids direct fs reads in src/lib, and caseFiles.stat/read keep the same
-  // containment, unreadable-is-not-missing, and size-budget classification.
-  const files = caseFiles(baseDir)
-  let stat: fs.Stats | null
-  try {
-    stat = files.stat(pathAbs)
-  } catch {
-    return { content: null, missing: false }
-  }
-  if (stat === null) return { content: null, missing: true }
-  if (!stat.isFile() || stat.size > SCRIPT_SIZE_BUDGET) return { content: null, missing: false }
-  try {
-    return { content: files.read(pathAbs), missing: false }
-  } catch {
-    return { content: null, missing: false }
-  }
-}
-
-export interface ShellScriptFile {
-  readonly path: string
-  readonly content: string | null
-  readonly missing: boolean
-  readonly head: string
-}
-
-/**
- * Read the script files a statement executes. Content created earlier in the
- * same command (`printf '…' > work/s.sh; bash work/s.sh`) is recovered from the
- * command text because the file does not exist yet when the guard runs.
- */
-export function shellScriptFilesOfStatement(
-  statement: readonly string[],
-  command: string,
-  cwd: string,
-  baseDir: string,
-  startCwd = cwd,
-): ShellScriptFile[] {
-  const { head, args } = unwrapStatementHead(statement)
-  const paths = shellScriptPathsOf(head, args)
-  if (paths.length === 0) return []
-  // Process substitution is a runtime-generated script (bash <(…)): its text is
-  // not a path the guard can read, so fail closed rather than treat it as missing.
-  if (statement.some(word => word.includes('<(') || word.includes('>('))) {
-    return [{ path: '<process-substitution>', content: null, missing: false, head }]
-  }
-  const createdRaw = shellLiteralFileWrites(command, startCwd)
-  const created = new Map<string, string>()
-  for (const [key, value] of createdRaw) created.set(canonicalPath(key), value)
-  // Replay `NAME=value` assignments so `f=work/s.sh; bash $f` names the real
-  // script file (review finding: raw operands were not expanded).
-  const vars = new Map<string, string>()
-  for (const st of shellStatements(command)) recordShellAssignments(st, vars, text => expandShellWord(text, vars))
-  const files: ShellScriptFile[] = []
-  for (const raw of paths) {
-    const expandedRaw = expandShellWord(raw, vars)
-    if (/[$`]/.test(expandedRaw)) {
-      files.push({ path: expandedRaw, content: null, missing: false, head })
-      continue
-    }
-    const pathAbs = path.posix.normalize(expandedRaw.startsWith('/') ? expandedRaw : `${cwd}/${expandedRaw}`)
-    // The governed case CLI is not an arbitrary script: its subcommand decides,
-    // and shellEgressDecision still reads the wrapper to prove it is canonical.
-    if (CASE_CLI_SCRIPT_BASENAMES.has(path.posix.basename(pathAbs).toLowerCase()) && path.posix.basename(path.posix.dirname(pathAbs)) === 'bin') continue
-    const literal = created.get(canonicalPath(pathAbs))
-    if (literal !== undefined) {
-      files.push({ path: pathAbs, content: literal, missing: false, head })
-      continue
-    }
-    const read = readScriptFile(pathAbs, baseDir)
-    files.push({ path: pathAbs, content: read.content, missing: read.missing, head })
-  }
-  return files
-}
-
-/** Write targets implied by an executed script body. */
-function scriptContentWriteTargets(
-  head: string,
-  content: string,
-  cwd: string,
-  baseDir: string,
-  depth: number,
-): ShellWriteTargetScan {
-  const targets: string[] = []
-  const unresolved: string[] = []
-  if (SCRIPT_SHELL_HEADS.has(head) || head === 'source' || head === '.') {
-    return shellWriteTargetsFrom(content, cwd, baseDir, depth + 1)
-  }
-  if (SCRIPT_INTERPRETER_HEADS.has(head)) {
-    targets.push(...inlineScriptTargets(head, ['-c', content], cwd))
-    return { targets, unresolved }
-  }
-  if (head === 'sed') {
-    for (const line of content.split('\n')) {
-      const target = sedWriteTarget([line], [line])
-      if (target !== null) {
-        targets.push(path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`))
-      }
-    }
-    return { targets, unresolved }
-  }
-  if (AWK_SCRIPT_HEADS.has(head)) {
-    if (!/(?:print|printf)\b[^;}\n]*(?:>>?|\|)|\bsystem\s*\(|\|\s*getline/i.test(content)) return { targets, unresolved }
-    for (const literal of quotedPathLiterals(content)) {
-      targets.push(path.posix.normalize(literal.startsWith('/') ? literal : `${cwd}/${literal}`))
-    }
-  }
-  return { targets, unresolved }
-}
-
-/** The text a pipeline stage writes to stdout for a simple `printf`/`echo`/`cat`. */
-export function shellStageOutputText(stage: string, cwd: string): string | null {
-  const statements = shellStatements(stage)
-  if (statements.length !== 1) return null
-  const { head, args } = unwrapStatementHead(statements[0] ?? [])
-  const operands = plainOperands(args)
-  if (head === 'printf') return printfText(operands)
-  if (head === 'echo') return echoText(operands)
-  if (head === 'cat') {
-    const files = operands.filter(arg => !arg.startsWith('-') && arg !== '-')
-    if (files.length === 0) return null
-    let out = ''
-    for (const file of files) {
-      const read = readScriptFile(path.posix.normalize(file.startsWith('/') ? file : `${cwd}/${file}`), cwd)
-      if (read.content === null) return null
-      out += read.content
-    }
-    return out
-  }
-  return null
+  return targets
 }
 
 /** Extract the destination file of a `sed` `w`/`W` or `s///w` command, if any. */
@@ -1609,68 +668,26 @@ export function sedWriteTarget(args: readonly string[], words: readonly string[]
   return null
 }
 
-const HEREDOC_MARKER = /<<-?\s*(?:'([^'\n]*)'|"([^"\n]*)"|\\([A-Za-z_][A-Za-z0-9_]*)|([A-Za-z_][A-Za-z0-9_]*))/g
+const HEREDOC_MARKER = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g
 
-export interface ShellHeredocPart {
-  readonly body: string
-  /** True when the delimiter was quoted or escaped: bash expands nothing in the body. */
-  readonly quoted: boolean
-}
-
-/** Every heredoc body in one command, with whether bash expands it. */
-export function shellHeredocParts(command: string): ShellHeredocPart[] {
-  const parts: ShellHeredocPart[] = []
+/** The bodies of every heredoc in one command, in order. */
+function heredocBodies(command: string): string[] {
+  const bodies: string[] = []
   const lines = command.split('\n')
   for (let index = 0; index < lines.length; index += 1) {
     const line = lines[index] ?? ''
     HEREDOC_MARKER.lastIndex = 0
     const marker = HEREDOC_MARKER.exec(line)
-    const delimiter = marker?.[1] ?? marker?.[2] ?? marker?.[3] ?? marker?.[4]
+    const delimiter = marker?.[2]
     if (delimiter === undefined) continue
-    const quoted = marker?.[4] === undefined
     const body: string[] = []
     for (index += 1; index < lines.length; index += 1) {
       if ((lines[index] ?? '').trim() === delimiter) break
       body.push(lines[index] ?? '')
     }
-    parts.push({ body: body.join('\n'), quoted })
-  }
-  return parts
-}
-
-/** The bodies of every heredoc in one command, in order. */
-export function shellHeredocBodies(command: string): string[] {
-  return shellHeredocParts(command).map(part => part.body)
-}
-
-/**
- * Command substitutions inside an unquoted heredoc body. Quotes are literal
- * text in a heredoc body, so only backslash escapes suppress expansion.
- */
-export function shellHeredocSubstitutions(body: string): string[] {
-  const out: string[] = []
-  for (let index = 0; index < body.length; index += 1) {
-    const char = body[index] ?? ''
-    if (char === '\\') { index += 1; continue }
-    if (char === '$' && body[index + 1] === '(') {
-      const end = scanShellParenEnd(body, index + 1)
-      if (end >= 0) {
-        const text = body.slice(index + 2, end).trim()
-        if (text !== '') out.push(text)
-        index = end
-        continue
-      }
-    }
-    if (char === '`') {
-      const end = scanShellBacktickEnd(body, index)
-      if (end >= 0) {
-        const text = body.slice(index + 1, end).trim()
-        if (text !== '') out.push(text)
-        index = end
-      }
-    }
+    bodies.push(body.join('\n'))
   }
-  return out
+  return bodies
 }
 
 /** Path-shaped string literals in one script body. */
@@ -1721,18 +738,15 @@ function pipelineConsumers(command: string): Array<{ readonly sources: string[]
  * @returns one string per pipeline stage (a plain command is one stage)
  */
 export function shellPipelines(command: string): string[] {
-  // Comment tails and heredoc bodies are data, not code: blank them before
-  // splitting so an apostrophe there cannot swallow the pipe (BUG-915).
-  const code = shellCodeOnly(command)
   const stages: string[] = []
   let current = ''
   let quote = ''
-  for (let index = 0; index < code.length; index += 1) {
-    const char = code[index] ?? ''
+  for (let index = 0; index < command.length; index += 1) {
+    const char = command[index] ?? ''
     if (quote !== '') {
       current += char
-      if (quote === '"' && char === '\\' && index + 1 < code.length) {
-        current += code[index + 1] ?? ''
+      if (quote === '"' && char === '\\' && index + 1 < command.length) {
+        current += command[index + 1] ?? ''
         index += 1
         continue
       }
@@ -1744,29 +758,29 @@ export function shellPipelines(command: string): string[] {
       current += char
       continue
     }
-    if (char === '$' && code[index + 1] === "'") {
-      const end = ansiCQuoteEnd(code, index)
+    if (char === '$' && command[index + 1] === "'") {
+      const end = ansiCQuoteEnd(command, index)
       if (end >= 0) {
-        current += code.slice(index, end + 1)
+        current += command.slice(index, end + 1)
         index = end
         continue
       }
     }
-    if (char === '\\' && index + 1 < code.length) {
-      if (code[index + 1] === '\n') {
+    if (char === '\\' && index + 1 < command.length) {
+      if (command[index + 1] === '\n') {
         index += 1
         continue
       }
-      current += char + (code[index + 1] ?? '')
+      current += char + (command[index + 1] ?? '')
       index += 1
       continue
     }
     if (char === '|') {
-      if (index > 0 && code[index - 1] === '>') {
+      if (index > 0 && command[index - 1] === '>') {
         current += char
         continue
       }
-      if (code[index + 1] === '|') {
+      if (command[index + 1] === '|') {
         current += '||'
         index += 1
         continue
````

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts` (`wrappedShellScript` / `shellCommandTouchesProtected`)
- `packages/bizsim-pack/src/hitl/egress.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

