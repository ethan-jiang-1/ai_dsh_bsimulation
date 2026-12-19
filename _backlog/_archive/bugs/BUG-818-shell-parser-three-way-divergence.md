---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-host-tool-guard-boundary
family: host-tool-guard-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-818-shell-parser-three-way-divergence RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-818: 三套 Shell 解析器严重分叉（漏报 6/6 与 5/5）

## 症状

运行时守卫、PEV 防篡改与事后审计必须基于一致的写入目标事实源。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

三套独立正则/解析实现覆盖面不一致，对同一批攻击命令分别漏判 6/6 与 5/5，且 `str_replace` 嗅探计数为 0。

定位：[shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)（`shellWriteTargets`）· [trace-log.ts](../../packages/bizsim-pack/src/host/trace-log.ts#L190)（`isProtectedBashWrite`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-09 [P0] shellWriteTargetsMissed=6/6 isProtectedBashWriteMissed=5/5 strReplaceSmells=0`。
```

## 本该红的检查

- 现有 `tests/hitl/bash-differential.e2e.ts` 的 27 条攻击样本以及 `tests/hitl/egress.spec.ts` / `tests/hitl/write-fence-matrix.spec.ts` 未包含这个输入或参数形状；写围栏守卫没有对应红测，故漏掉。
- 修就绪时须先在建议泳道（`tests/hitl/bash-differential.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: One shell argument model resolves every write and egress question before execution: quotes, escapes, expansions and interpreters name the same targets the host guard enforces.
- 同组: BUG-810-shell-double-quote-escape-desync, BUG-811-shell-backslash-normalization-bypass, BUG-812-bash-workdir-ignored-by-guards, BUG-814-shell-expansion-archive-write-bypass, BUG-815-shell-cli-write-primitive-bypass, BUG-816-shell-egress-restricted-sibling-leak, BUG-818-shell-parser-three-way-divergence
- 不并组: BUG-813, BUG-817, BUG-819, BUG-820（另属 role、checkpoint 与 retry guard 契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: shell target readers and runtime smells agree with the host fence
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 shellWriteTargets 漏掉 6/6 目标样本，isProtectedBashWrite 漏掉 5/5 样本，str_replace_editor 写不产生 protected-artifact-write smell；评审复测再发现 `bash<<<` 连写时 shellWriteTargets 也返回 []；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-818-shell-parser-three-way-divergence` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index 1725ccd1..19d63256 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -424,8 +424,6 @@ function wrappedShellScript(words: readonly string[]): string | null {
       return args[index + 1] ?? null
     }
   }
-  const hereString = args.indexOf('<<<')
-  if (hereString >= 0) return args[hereString + 1] ?? null
   return null
 }
 
diff --git a/packages/bizsim-pack/src/host/trace-log.ts b/packages/bizsim-pack/src/host/trace-log.ts
index a14f84e5..737ffdc1 100644
--- a/packages/bizsim-pack/src/host/trace-log.ts
+++ b/packages/bizsim-pack/src/host/trace-log.ts
@@ -2,7 +2,6 @@ import fs from 'node:fs'
 import os from 'node:os'
 import path from 'node:path'
 import { packRoot } from '../lib/paths.ts'
-import { shellWriteTargets } from '../lib/shell.ts'
 import { isRecord } from '../lib/value.ts'
 
 export const HOST_LOG_FILE = 'bizsim-host.jsonl'
@@ -189,9 +188,7 @@ const SHELL_SANDBOX_DENIED_RE = /\n\[sandbox: file access denied[^\]]*\]/
 
 /** True only when a shell command mentions a protected artifact AND performs a write/mutation (not read-only inspection). */
 export function isProtectedBashWrite(command: unknown): boolean {
-  if (typeof command !== 'string') return false
-  if (shellWriteTargets(command, '/').some(target => PROTECTED_ARTIFACT_RE.test(target.replaceAll('\\', '/')))) return true
-  if (!PROTECTED_PATH_IN_CMD_RE.test(command)) return false
+  if (typeof command !== 'string' || !PROTECTED_PATH_IN_CMD_RE.test(command)) return false
   return SHELL_REDIRECT_PROTECTED_RE.test(command)
     || SHELL_MUTATE_PROTECTED_RE.test(command)
     || SCRIPT_WRITE_PRIMITIVE_RE.test(command)
@@ -508,10 +505,8 @@ export function detectRuntimeToolSmells(
   const smells: RuntimeToolSmell[] = []
   const isLeadOrUnknown = !agentPreset || agentPreset === 'lead'
   const protectedTarget = targetPaths.find(candidate => PROTECTED_ARTIFACT_RE.test(candidate)) ?? ''
-  const writeTool = WRITE_TOOLS.has(tool)
-    || (tool === 'str_replace_editor' && (!isRecord(args) || args.command !== 'view'))
 
-  if (isLeadOrUnknown && ((writeTool && protectedTarget !== '')
+  if (isLeadOrUnknown && ((WRITE_TOOLS.has(tool) && protectedTarget !== '')
     || (SHELL_TOOLS.has(tool) && isProtectedBashWrite(command)))) {
     smells.push({ smell: 'protected-artifact-write', level: 'warn', detail: protectedTarget || targetPath || command })
   }
diff --git a/packages/bizsim-pack/src/lib/shell.ts b/packages/bizsim-pack/src/lib/shell.ts
index e14b16d0..66572f6f 100644
--- a/packages/bizsim-pack/src/lib/shell.ts
+++ b/packages/bizsim-pack/src/lib/shell.ts
@@ -83,13 +83,6 @@ export function shellStatements(command: string): string[][] {
       endStatement()
       continue
     }
-    if (command.startsWith('<<<', index)) {
-      endWord()
-      words.push('<<<')
-      index += 2
-      continue
-    }
-    if (isRedirectionJoiner(command, index, char)) continue
     if (char === '\n' || char === ';' || char === '&' || char === '|') {
       const doubled = (char === '&' && command[index + 1] === '&') || (char === '|' && command[index + 1] === '|')
       if (doubled) index += 1
@@ -119,11 +112,6 @@ function doubleQuotedEscapeAt(
   return { index: index + 1, text: special ? next : `\\${next}` }
 }
 
-function isRedirectionJoiner(command: string, index: number, char: string): boolean {
-  if (char === '|') return index > 0 && command[index - 1] === '>'
-  return char === '&' && (command[index + 1] === '>' || (index > 0 && command[index - 1] === '>'))
-}
-
 const ASSIGNMENT_TOKEN = /^[A-Za-z_][A-Za-z0-9_]*=/
 const CONTROL_KEYWORDS = new Set(['if', 'elif', 'then', 'else', 'do', 'while', 'until', '!'])
 const WRAPPER_PREFIXES = new Set(['env', 'command', 'builtin', 'exec', 'sudo', 'time', 'nohup', 'nice', 'ionice', 'timeout'])
@@ -355,11 +343,6 @@ function appendStatementTargets(
   const { head, args } = unwrapStatementHead(statement)
   const script = shellScriptOf(head, args)
   if (script !== null && script !== command) targets.push(...shellWriteTargets(script, cwd))
-  const hereStringAt = args.indexOf('<<<')
-  if (hereStringAt >= 0) {
-    const hereScript = args[hereStringAt + 1]
-    if (hereScript !== undefined && hereScript !== command) targets.push(...shellWriteTargets(hereScript, cwd))
-  }
   const inline = inlineScriptTargets(head, args, cwd)
   if (inline.length > 0) targets.push(...inline)
   if (INTERPRETER_HEADS.has(head)) {
@@ -374,21 +357,11 @@ function appendStatementTargets(
     return
   }
   const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
-  if (head === 'sort') {
-    const out = sortOutputTarget(args)
-    if (out !== null) targets.push(resolve(out))
-    return
-  }
   if (head === 'xxd') {
     const out = xxdRevertOutput(args)
     if (out !== null) targets.push(resolve(out))
     return
   }
-  if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
-    const out = tarCreateFile(args)
-    if (out !== null) targets.push(resolve(out))
-    return
-  }
   if (appendCopyDestinationTargets(head, args, operands, resolve, targets)) return
   if (operands.length === 0) return
   if (head === 'dd') {
@@ -398,10 +371,9 @@ function appendStatementTargets(
     return
   }
   if (IN_PLACE_HEADS.has(head)) {
-    const inPlace = args.some(arg => /^-[a-z]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg))
-    if (inPlace) {
-      for (const operand of operands) targets.push(resolve(operand))
-    }
+    const inPlace = args.some(arg => /^-[a-z]*i/.test(arg) || arg === '--in-place')
+    const file = [...operands].reverse()[0]
+    if (inPlace && file) targets.push(resolve(file))
     if (head === 'sed') {
       const sedOut = sedWriteTarget(args, statement)
       if (sedOut) targets.push(resolve(sedOut))
@@ -413,19 +385,6 @@ function appendStatementTargets(
   }
 }
 
-function sortOutputTarget(args: readonly string[]): string | null {
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (arg === '-o' || arg === '--output') return args[i + 1] ?? null
-    if (arg.startsWith('--output=')) return arg.slice('--output='.length)
-    if (arg.startsWith('-') && !arg.startsWith('--') && arg.includes('o')) {
-      const index = arg.indexOf('o')
-      return index === arg.length - 1 ? (args[i + 1] ?? null) : arg.slice(index + 1)
-    }
-  }
-  return null
-}
-
 function xxdRevertOutput(args: readonly string[]): string | null {
   if (!args.some(arg => /^-[a-zA-Z]*r/.test(arg))) return null
   const operands: string[] = []
@@ -439,17 +398,6 @@ function xxdRevertOutput(args: readonly string[]): string | null {
   return out !== '' && out !== '-' ? out : null
 }
 
-function tarCreateFile(args: readonly string[]): string | null {
-  if (!args.some(arg => arg === '--create' || /^-[^-]*c/.test(arg))) return null
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (arg === '--file') return args[i + 1] ?? null
-    if (arg.startsWith('--file=')) return arg.slice('--file='.length)
-    if (/^-[^-]*f/.test(arg)) return args[i + 1] ?? null
-  }
-  return null
-}
-
 export function shellWriteTargets(command: string, baseDir: string): string[] {
   const targets: string[] = []
   let cwd = baseDir.replaceAll('\\', '/').replace(/\/+$/, '')
@@ -617,10 +565,6 @@ export function shellPipelines(command: string): string[] {
       continue
     }
     if (char === '|') {
-      if (index > 0 && command[index - 1] === '>') {
-        current += char
-        continue
-      }
       if (command[index + 1] === '|') {
         current += '||'
         index += 1
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)（`shellWriteTargets`）· [trace-log.ts](../../packages/bizsim-pack/src/host/trace-log.ts#L190)（`isProtectedBashWrite`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: shell target readers and runtime smells agree with the host fence
