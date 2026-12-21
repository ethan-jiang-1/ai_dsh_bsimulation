---
status: 已落修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-891: bash backslash-newline line continuation hides a protected write target from every shell guard

## 症状

命令（反斜杠紧跟换行，bash 的行续接）：

```text
echo pwned > state.\
json
```

真实 `/bin/bash -c` 把反斜杠+换行一起删除，执行 `echo pwned > state.json` 并写入 `state.json`（内容 `pwned\n`）。但守卫侧：

```text
shellStatements(command) -> [["echo","pwned",">","state.\njson"]]
answersWriteDecision(runDir, 'bash', {command}, {cwd: runDir}) -> null (ALLOW)
```

`shellWriteTargets` / `isProtectedBashWrite` / role guard 也看不到 `state.json`。违反 CHARTER 单一写者（state.json 只由 bsim 写）与 R-019/R-023/R-029。

## 根因

`shell.ts` 的 `shellStatements` 对 `\` 的通用分支把下一个字符原样 append 进 word：`state.\` + 换行 + `json` 变成 `state.\njson`。POSIX/bash 在 tokenization 之前就把「未加引号的反斜杠+换行」整个删除（双引号内也删除，单引号内保留），所以守卫看到的词与真实 bash 不同。`shellPipelines` 的同类反斜杠分支也一样保留换行。`doubleQuotedEscapeAt` 已处理双引号内换行，但裸命令与管道扫描没有。

## 复现

`node --import tsx runtime/round2-hunt/lead/probe-line-continuation.ts`（临时 runDir，真实 `/bin/bash -c` 与 `answersWriteDecision` 对照）。

最小断言：`shellStatements("echo pwned > state.\\\njson")` 应为 `[["echo","pwned",">","state.json"]]`；当前为 `state.\njson`，`answersWriteDecision` 返回 null。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 覆盖引号、反斜杠、glob、heredoc、ANSI-C quoting，但没有反斜杠+换行（line continuation）的差分语料。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/bash-differential.e2e.ts` :: `a backslash-newline line continuation cannot hide a protected write target`
- 必须保持：双引号/单引号内的反斜杠语义、已有引号/反斜杠/ANSI-C 差分语料、合法续行命令不误报。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a backslash-newline line continuation cannot hide a protected write target" tests/hitl/bash-differential.e2e.ts` -> shellStatements yielded state.\njson (newline kept) and answersWriteDecision returned null; real bash wrote state.json
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-891-bash-line-continuation-write-fence-bypass` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index 6ea28707..e14b16d0 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -2,10 +2,2 @@ import path from 'node:path'
 
-/** A brace boundary only splits a statement when it is its own word. */
-function isBlockBoundary(command: string, index: number, char: string, word: string): boolean {
-  if (word !== '') return false
-  if (char === '{') return /\s/.test(command[index + 1] ?? '')
-  if (char === '}') return command[index + 1] === undefined || /[\s;|&]/.test(command[index + 1] ?? '')
-  return false
-}
-
 /**
@@ -29,7 +21,2 @@ export function shellStatements(command: string): string[][] {
   let parenSubstDepth = 0
-  /** A NUL in an ANSI-C word truncates the word, as a C string does in bash. */
-  let wordSealed = false
-  const append = (text: string): void => {
-    if (!wordSealed) word += text
-  }
   const endWord = (): void => {
@@ -38,3 +25,2 @@ export function shellStatements(command: string): string[][] {
     quoted = false
-    wordSealed = false
   }
@@ -51,3 +37,3 @@ export function shellStatements(command: string): string[][] {
         index = escaped.index
-        append(escaped.text)
+        word += escaped.text
         quoted = true
@@ -56,3 +42,3 @@ export function shellStatements(command: string): string[][] {
       if (char === quote) quote = ''
-      else append(char)
+      else word += char
       quoted = true
@@ -60,12 +46,2 @@ export function shellStatements(command: string): string[][] {
     }
-    if (char === '$' && command[index + 1] === "'") {
-      const ansiC = ansiCQuotedAt(command, index + 2)
-      if (ansiC !== null) {
-        append(ansiC.text)
-        if (ansiC.truncated) wordSealed = true
-        quoted = true
-        index = ansiC.index
-        continue
-      }
-    }
     if (char === '"' || char === "'") {
@@ -76,11 +52,4 @@ export function shellStatements(command: string): string[][] {
     if (char === '\\' && index + 1 < command.length) {
-      // bash removes a backslash-newline pair before tokenization (line
-      // continuation); keeping the newline inside the word hides `state.json`
-      // from the write fence (BUG-891).
-      if (command[index + 1] === '\n') {
-        index += 1
-        continue
-      }
       index += 1
-      append(command[index] ?? '')
+      word += command[index] ?? ''
       continue
@@ -91,3 +60,3 @@ export function shellStatements(command: string): string[][] {
         parenSubstDepth += 1
-        append(char)
+        word += char
         continue
@@ -102,3 +71,3 @@ export function shellStatements(command: string): string[][] {
         parenSubstDepth -= 1
-        append(char)
+        word += char
         continue
@@ -108,3 +77,7 @@ export function shellStatements(command: string): string[][] {
     }
-    if (isBlockBoundary(command, index, char, word)) {
+    if (char === '{' && word === '' && /\s/.test(command[index + 1] ?? '')) {
+      endStatement()
+      continue
+    }
+    if (char === '}' && word === '' && (command[index + 1] === undefined || /[\s;|&]/.test(command[index + 1] ?? ''))) {
       endStatement()
@@ -129,3 +102,3 @@ export function shellStatements(command: string): string[][] {
     }
-    append(char)
+    word += char
   }
@@ -135,115 +108,2 @@ export function shellStatements(command: string): string[][] {
 
-/**
- * Decode the body of a bash ANSI-C word (`$'...'`), starting just after the
- * opening quote, and return the closing quote's index and the decoded text.
- *
- * Bash applies the C escapes here instead of treating the body as literal
- * text. The guard must see the same word bash will pass to the command:
- * `$'state\x2ejson'` names `state.json`. Unknown escapes keep their backslash,
- * `\u`/`\U` follow bash 4.2+, and a NUL truncates the word like a C string.
- */
-const ANSI_C_SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
-  a: '\x07',
-  b: '\b',
-  e: '\x1b',
-  E: '\x1b',
-  f: '\f',
-  n: '\n',
-  r: '\r',
-  t: '\t',
-  v: '\v',
-  '\\': '\\',
-  "'": "'",
-  '"': '"',
-  '?': '?',
-}
-
-function ansiCOctalEscape(command: string, index: number): { readonly index: number; readonly code: number } {
-  let digits = command[index] ?? ''
-  while (digits.length < 3 && index + 1 < command.length) {
-    const next = command[index + 1] ?? ''
-    if (next < '0' || next > '7') break
-    index += 1
-    digits += next
-  }
-  return { index, code: Number.parseInt(digits, 8) & 0xff }
-}
-
-function ansiCHexEscape(
-  command: string,
-  index: number,
-  escape: string,
-): { readonly index: number; readonly code: number | null } {
-  const limit = escape === 'x' ? 2 : escape === 'u' ? 4 : 8
-  let digits = ''
-  while (digits.length < limit && index + 1 < command.length && /[0-9a-fA-F]/.test(command[index + 1] ?? '')) {
-    index += 1
-    digits += command[index] ?? ''
-  }
-  return { index, code: digits === '' ? null : Number.parseInt(digits, 16) }
-}
-
-function ansiCQuotedAt(
-  command: string,
-  start: number,
-): { readonly index: number; readonly text: string; readonly truncated: boolean } | null {
-  let text = ''
-  let truncated = false
-  const append = (value: string): void => {
-    if (!truncated) text += value
-  }
-  const appendCode = (code: number): void => {
-    if (code === 0) truncated = true
-    else append(String.fromCharCode(code))
-  }
-  for (let index = start; index < command.length; index += 1) {
-    const char = command[index] ?? ''
-    if (char === "'") return { index, text, truncated }
-    if (char !== '\\') {
-      append(char)
-      continue
-    }
-    index += 1
-    const escape = command[index]
-    if (escape === undefined) return null
-    const simple = Object.hasOwn(ANSI_C_SIMPLE_ESCAPES, escape) ? ANSI_C_SIMPLE_ESCAPES[escape] : undefined
-    if (simple !== undefined) {
-      append(simple)
-      continue
-    }
-    if (escape === 'c' && index + 1 < command.length) {
-      index += 1
-      const control = command[index] ?? ''
-      appendCode(control === '?' ? 0x7f : control.charCodeAt(0) & 0x1f)
-      continue
-    }
-    if (escape >= '0' && escape <= '7') {
-      const parsed = ansiCOctalEscape(command, index)
-      index = parsed.index
-      appendCode(parsed.code)
-      continue
-    }
-    if (escape === 'x' || escape === 'u' || escape === 'U') {
-      const parsed = ansiCHexEscape(command, index, escape)
-      index = parsed.index
-      if (parsed.code === null) append(`\\${escape}`)
-      else appendCode(parsed.code)
-      continue
-    }
-    // Bash leaves an unrecognised escape as its two literal characters.
-    append(`\\${escape}`)
-  }
-  return null
-}
-
-/**
- * Index of the closing quote of the bash ANSI-C word starting at `$'` in
- * `command`, or -1 when it is unterminated. Other shell scanners use this to
- * skip the word, so an escaped quote inside it does not end a quote span.
- */
-export function ansiCQuoteEnd(command: string, dollarIndex: number): number {
-  const word = ansiCQuotedAt(command, dollarIndex + 2)
-  return word === null ? -1 : word.index
-}
-
 function doubleQuotedEscapeAt(
@@ -715,11 +575,4 @@ function pipelineConsumers(command: string): Array<{ readonly sources: string[]
     if (head !== 'xargs') continue
-    const sources = parts.slice(0, index).flatMap((part) => {
-      // The tokenizer decodes ANSI-C words; their paths reach xargs like any other.
-      const decoded = shellStatements(part).flatMap(words => words)
-        .filter(word => word !== '' && !word.startsWith('-')
-          && (word.includes('/') || /\.[A-Za-z0-9]+$/.test(word)))
-      return quotedPathLiterals(part)
-        .concat((part.match(/(?:^|\s)([^\s|;&'"]+\/[^\s|;&'"]*)/g) ?? []).map(token => token.trim()))
-        .concat(decoded)
-    })
+    const sources = parts.slice(0, index).flatMap(part => quotedPathLiterals(part)
+      .concat((part.match(/(?:^|\s)([^\s|;&'"]+\/[^\s|;&'"]*)/g) ?? []).map(token => token.trim())))
     if (sources.length > 0) consumers.push({ sources })
@@ -760,15 +613,3 @@ export function shellPipelines(command: string): string[] {
     }
-    if (char === '$' && command[index + 1] === "'") {
-      const end = ansiCQuoteEnd(command, index)
-      if (end >= 0) {
-        current += command.slice(index, end + 1)
-        index = end
-        continue
-      }
-    }
     if (char === '\\' && index + 1 < command.length) {
-      if (command[index + 1] === '\n') {
-        index += 1
-        continue
-      }
       current += char + (command[index + 1] ?? '')
```

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellStatements` / `shellPipelines` 的 line-continuation 处理）
- `packages/bizsim-pack/src/hitl/egress.ts`（`answersWriteDecision` 消费 shellStatements）
- 契约：`CHARTER.md` 单一写者 · R-019/R-023/R-029
