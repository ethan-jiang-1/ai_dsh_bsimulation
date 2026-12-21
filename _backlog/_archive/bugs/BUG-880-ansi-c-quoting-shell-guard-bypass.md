---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-880-ansi-c-quoting-shell-guard-bypass RED then GREEN
---

# BUG-880: bash ANSI-C quoting $'...' bypasses the shell write fence and the Lead role guard

## 症状

Lead agent 在 `cwd=runDir` 执行 `echo pwned > $'state\x2ejson'`：

```text
answersWriteDecision -> ALLOW
shellEgressDecision  -> ALLOW
evaluateHostToolGuard -> ALLOW
/bin/bash -c ... -> state.json 变成 "pwned\n"
```

同类：`mkdir -p panel/verdicts && echo '{}' > $'panel/verdicts/x.json'`（ALLOW，真 bash 写入 verdict）；`$'pev/a/iter-1/VALIDATE.md'`（ALLOW，真 bash 写入）。违反 CHARTER 单一写者（state.json 只能由 bsim 写）与 R-019/R-023/R-029（Lead 不得写 panel/verdicts/*.json 或 pev/.../VALIDATE.md）。

## 根因

lib/shell.ts 的 `shellStatements` 不解析 bash ANSI-C quoting：`$'state\x2ejson'` 被 token 成带 `$` 前缀的字面 `$state\x2ejson`。于是 `answersWriteDecision` → `resolvedProtectedEntry` 不命中；`namesProtectedFragment`/`expansionProbe` 去掉 `$state` 后剩 `\x2ejson`，不匹配受保护 basename，`writesUnresolvableTarget` 返回 false；`mentionsProtectedPath` 无字面命中。Lead role guard 的 `caseTargetHits` 同样拿 `$panel/verdicts/x.json`，`resolveOutsideCaseDenied` 需要 `/panel/...` 边界，被 `$` 破坏。真实 DSH bash-local 走 `bash -c`，会解码 `\x2e` 为 `.`。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E5 段：fresh decision_review run、Lead agent、cwd=runDir，跑真实 `/bin/bash -c` 后检查 state.json / panel/verdicts/x.json）

## 本该红的检查

shell-parser 差分测试覆盖了引号、反斜杠、glob、展开与 heredoc，但没有 ANSI-C quoting（`$'...'`）；没有 `$'state\x2ejson'` 必须 token 成 `state.json` 的断言，也没有用真 `bash -c` 打 ANSI-C 引号受保护路径的 guard 测试。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/bash-differential.e2e.ts` :: `ANSI-C quoting of a protected path is denied by every shell guard`
- 必须保持：合法 bash 命令的通过行为与既有引号/反斜杠差分语料。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "ANSI-C quoting of a protected path is denied by every shell guard" tests/hitl/bash-differential.e2e.ts` -> shellStatements tokenized $'state\x2ejson' as $state\x2ejson (not state.json); guard ALLOW
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-880-ansi-c-quoting-shell-guard-bypass` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index be541ffb..1725ccd1 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -8,3 +8,2 @@ import {
   RECURSIVE_COPY_FLAG,
-  ansiCQuoteEnd,
   plainOperands,
@@ -350,6 +349,2 @@ function scanParenSpan(command: string, openIndex: number): number {
     }
-    if (ch === '$' && command[i + 1] === "'") {
-      const end = ansiCQuoteEnd(command, i)
-      if (end >= 0) { i = end; continue }
-    }
     if (ch === "'" || ch === '"') { quote = ch; continue }
@@ -377,10 +372,2 @@ function scanNestedSubstitutions(command: string): { readonly bodies: string[];
     }
-    if (quote === '' && ch === '$' && command[i + 1] === "'") {
-      const end = ansiCQuoteEnd(command, i)
-      if (end >= 0) {
-        sanitized += command.slice(i, end + 1)
-        i = end
-        continue
-      }
-    }
     if (ch === '\\' && i + 1 < command.length) {
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index 83bb90db..e14b16d0 100644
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
@@ -77,3 +53,3 @@ export function shellStatements(command: string): string[][] {
       index += 1
-      append(command[index] ?? '')
+      word += command[index] ?? ''
       continue
@@ -84,3 +60,3 @@ export function shellStatements(command: string): string[][] {
         parenSubstDepth += 1
-        append(char)
+        word += char
         continue
@@ -95,3 +71,3 @@ export function shellStatements(command: string): string[][] {
         parenSubstDepth -= 1
-        append(char)
+        word += char
         continue
@@ -101,3 +77,7 @@ export function shellStatements(command: string): string[][] {
     }
-    if (isBlockBoundary(command, index, char, word)) {
+    if (char === '{' && word === '' && /\s/.test(command[index + 1] ?? '')) {
+      endStatement()
+      continue
+    }
+    if (char === '}' && word === '' && (command[index + 1] === undefined || /[\s;|&]/.test(command[index + 1] ?? ''))) {
       endStatement()
@@ -122,3 +102,3 @@ export function shellStatements(command: string): string[][] {
     }
-    append(char)
+    word += char
   }
@@ -128,115 +108,2 @@ export function shellStatements(command: string): string[][] {
 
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
@@ -708,11 +575,4 @@ function pipelineConsumers(command: string): Array<{ readonly sources: string[]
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
@@ -753,10 +613,2 @@ export function shellPipelines(command: string): string[] {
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
```

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellStatements` / `shellWriteTargets` / `shellPipelines`）
- `packages/bizsim-pack/src/hitl/egress.ts`（`answersWriteDecision` / `namesProtectedFragment` / `expansionProbe`）
- `packages/bizsim-pack/src/hitl/role-guard.ts`（`caseTargetHits` / `resolveOutsideCaseDenied`）
- 契约：`CHARTER.md` 单一写者 · R-019/R-023/R-029
