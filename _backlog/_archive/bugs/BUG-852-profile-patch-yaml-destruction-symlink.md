---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cli-deployment-trace-integrity
family: cli-deployment-trace-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-852-profile-patch-yaml-destruction-symlink RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-852: `profile-patch.ts` 破坏 YAML 结构/注释、漏删受注释旧行且 `writeProfilePatch` 跟随符号链接越界写入

## 症状

修改用户所有的 `cordis.patch.yml` 必须保序、保注释、精准移除目标行且不得穿透符号链接写入其他目录。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

删除目标行时误删裸 `-` 兄弟行并丢失注释；`uninstall --legacy-rows` 对带注释旧行移除数为 0；键序、YAML 双单引号 `''` 转义及嵌套 `config.disabled` 均误解析；`writeProfilePatch` 穿透符号链接写入模拟全局目录。

定位：[scripts/bsim/env.ts](../../packages/bizsim-pack/scripts/bsim/env.ts#L195)（`writeProfilePatch`）· [scripts/bsim/profile-patch.ts](../../packages/bizsim-pack/scripts/bsim/profile-patch.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-44 [P1] delBare="[]\n" unRem=0 commentKept=false keyOrder=false apos={"found":true,"id":"workspace-controller","documentsDirectory":"/Users/O","disabled":true,"unsupported":null} symEscaped=true`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: CLI input, profile-patch ownership, deployment isolation, trace projection, session summary, and migration/navigation boundaries fail closed without residue or host-path leakage.
- 同组: BUG-851-cli-value-flag-swallows-help, BUG-852-profile-patch-yaml-destruction-symlink, BUG-853-doctor-home-warning-setup-leftover, BUG-854-trace-summary-host-path-and-broken-table, BUG-855-session-summary-tool-latch-zstd-crash, BUG-856-v8-gates-migrate-adopt-start-boundaries
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: profile patch preserves sibling rows and comments while refusing symlink ancestry
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-44 saw `delBare="[]\n"`, removed legacy rows 0, `commentKept=false`, `keyOrder=false`, truncated apostrophe path, and `symEscaped=true`. After the fix the sibling/comment rows survive, quote and key-order parse, and writeProfilePatch refuses the symlinked parent.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-852-profile-patch-yaml-destruction-symlink` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/profile-patch.ts a/packages/bizsim-pack/scripts/bsim/profile-patch.ts
index 91b6418d..0b3cfba1 100644
--- b/packages/bizsim-pack/scripts/bsim/profile-patch.ts
+++ a/packages/bizsim-pack/scripts/bsim/profile-patch.ts
@@ -31,32 +31,21 @@ export interface RemoveRowsResult {
 }
 
 function stripScalar(raw: unknown): string {
-  const value = asText(raw).trim()
-  if (value.startsWith("'")) {
-    let out = ''
+  let value = asText(raw).trim()
+  if (value.startsWith('"') || value.startsWith("'")) {
+    const quote = value[0]
+    let escaped = false
     for (let i = 1; i < value.length; i += 1) {
-      if (value[i] === "'") {
-        if (value[i + 1] === "'") {
-          out += "'"
-          i += 1
-          continue
-        }
-        return out
-      }
-      out += value[i] ?? ''
-    }
-    return value.slice(1)
-  }
-  if (value.startsWith('"')) {
-    let out = ''
-    for (let i = 1; i < value.length; i += 1) {
-      if (value[i] === '\\' && i + 1 < value.length) {
-        out += value[i + 1] ?? ''
-        i += 1
+      const char = value[i]
+      if (quote === '"' && char === '\\' && !escaped) {
+        escaped = true
         continue
       }
-      if (value[i] === '"') return out
-      out += value[i] ?? ''
+      if (char === quote && !escaped) {
+        value = value.slice(1, i)
+        return value.replaceAll('\\"', '"').replaceAll("\\'", "'").replaceAll('\\\\', '\\')
+      }
+      escaped = false
     }
     return value.slice(1)
   }
@@ -67,6 +56,11 @@ function indentation(line: string): number {
   return line.match(/^\s*/)?.[0].length ?? 0
 }
 
+function entryId(line: string): string | null {
+  const match = /^-\s+id\s*:\s*(.*)$/.exec(line.trim())
+  return match ? stripScalar(match[1]) : null
+}
+
 function splitLines(patch: unknown): string[] {
   return asText(patch).replace(/\r\n?/g, '\n').split('\n')
 }
@@ -84,6 +78,44 @@ function nonEmptyFlowArray(patch: unknown): boolean {
   return text.startsWith('[') && text !== '[]' && !text.startsWith('[]')
 }
 
+/** Parse the last top-level row carrying `id`. */
+export function findBlockRow(patch: unknown, id: string): BlockRowResult {
+  if (nonEmptyFlowArray(patch)) {
+    return { found: false, unsupported: 'flow-style root array' }
+  }
+  if (flowWorkspaceRow(patch) && id === 'workspace-controller') {
+    return { found: false, unsupported: 'flow-style workspace-controller row' }
+  }
+  const lines = splitLines(patch)
+  let current: BlockEntryDraft | null = null
+  let result: BlockEntryDraft | null = null
+  for (const line of lines) {
+    const indent = indentation(line)
+    if (indent === 0 && /^-\s+/.test(line)) {
+      current = entryId(line) === id ? { id, documentsDirectory: null, disabled: false } : null
+      if (current) result = current
+      continue
+    }
+    if (!current) continue
+    // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
+    if (line.trim() === '' || line.trim().startsWith('#')) continue
+    if (indent === 0) {
+      current = null
+      continue
+    }
+    const docs = /^\s+documentsDirectory\s*:\s*(.*)$/.exec(line)
+    if (docs) current.documentsDirectory = stripScalar(docs[1])
+    const disabled = /^\s+disabled\s*:\s*(.*)$/.exec(line)
+    if (disabled) current.disabled = /^(true|yes|on)$/i.test(stripScalar(disabled[1]))
+  }
+  return { found: Boolean(result), ...(result ?? {}), unsupported: null }
+}
+
+/** True when a top-level block row names `id` (quoted or unquoted). */
+export function hasBlockRow(patch: unknown, id: string): boolean {
+  return findBlockRow(patch, id).found
+}
+
 interface RawBlock {
   readonly lines: string[]
 }
@@ -94,7 +126,7 @@ function splitRows(patch: unknown): { readonly head: string[]; readonly blocks:
   const blocks: RawBlock[] = []
   let current: RawBlock | null = null
   for (const line of splitLines(patch)) {
-    if (indentation(line) === 0 && /^-(?:\s|$)/.test(line)) {
+    if (indentation(line) === 0 && /^-\s+/.test(line)) {
       current = { lines: [line] }
       blocks.push(current)
       continue
@@ -105,77 +137,6 @@ function splitRows(patch: unknown): { readonly head: string[]; readonly blocks:
   return { head, blocks }
 }
 
-function blockTopFields(block: RawBlock): Map<string, string> {
-  const entries: Array<{ readonly indent: number; readonly text: string }> = []
-  const first = block.lines[0] ?? ''
-  const inline = first.replace(/^\s*-\s?/, '').trim()
-  if (inline !== '') entries.push({ indent: 2, text: inline })
-  for (let index = 1; index < block.lines.length; index += 1) {
-    const line = block.lines[index] ?? ''
-    const text = line.trim()
-    if (text === '' || text.charAt(0) === '#') continue
-    entries.push({ indent: indentation(line), text })
-  }
-  if (entries.length === 0) return new Map()
-  const base = entries.reduce((lowest, entry) => Math.min(lowest, entry.indent), entries[0]?.indent ?? 0)
-  const fields = new Map<string, string>()
-  for (const entry of entries) {
-    if (entry.indent !== base) continue
-    const match = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(entry.text)
-    if (!match) continue
-    const key = (match[1] ?? '').toLowerCase()
-    if (!fields.has(key)) fields.set(key, match[2] ?? '')
-  }
-  return fields
-}
-
-function blockId(block: RawBlock): string | null {
-  const raw = blockTopFields(block).get('id')
-  return raw === undefined ? null : stripScalar(raw)
-}
-
-function blockDocumentsDirectory(block: RawBlock): string | null {
-  for (const line of block.lines) {
-    const inline = line.replace(/^\s*-\s?/, '').trim()
-    const match = /^documentsDirectory\s*:\s*(.*)$/.exec(inline)
-    if (match) return stripScalar(match[1])
-  }
-  return null
-}
-
-function blockDisabled(block: RawBlock): boolean {
-  const raw = blockTopFields(block).get('disabled')
-  return raw !== undefined && /^(true|yes|on)$/i.test(stripScalar(raw))
-}
-
-function toBlockEntry(block: RawBlock): BlockEntryDraft | null {
-  const id = blockId(block)
-  if (id === null) return null
-  return { id, documentsDirectory: blockDocumentsDirectory(block), disabled: blockDisabled(block) }
-}
-
-/** Parse the last top-level row carrying `id`. */
-export function findBlockRow(patch: unknown, id: string): BlockRowResult {
-  if (nonEmptyFlowArray(patch)) {
-    return { found: false, unsupported: 'flow-style root array' }
-  }
-  if (flowWorkspaceRow(patch) && id === 'workspace-controller') {
-    return { found: false, unsupported: 'flow-style workspace-controller row' }
-  }
-  const { blocks } = splitRows(patch)
-  let result: BlockEntryDraft | null = null
-  for (const block of blocks) {
-    const entry = toBlockEntry(block)
-    if (entry?.id === id) result = entry
-  }
-  return { found: Boolean(result), ...(result ?? {}), unsupported: null }
-}
-
-/** True when a top-level block row names `id` (quoted or unquoted). */
-export function hasBlockRow(patch: unknown, id: string): boolean {
-  return findBlockRow(patch, id).found
-}
-
 function joinRows(head: readonly string[], blocks: readonly RawBlock[]): string {
   const header = head.join('\n').trimEnd()
   const body = blocks.map(block => block.lines.join('\n').trimEnd()).filter(Boolean).join('\n\n')
@@ -185,16 +146,6 @@ function joinRows(head: readonly string[], blocks: readonly RawBlock[]): string
   return `${header ? `${header}\n\n` : ''}${body}\n`
 }
 
-function splitTrailingTrivia(lines: readonly string[]): { readonly body: string[]; readonly trivia: string[] } {
-  let end = lines.length
-  while (end > 1) {
-    const text = (lines[end - 1] ?? '').trim()
-    if (text !== '' && text.charAt(0) !== '#') break
-    end -= 1
-  }
-  return { body: lines.slice(0, end), trivia: lines.slice(end) }
-}
-
 /**
  * Remove the top-level rows `shouldRemove(id, blockText)` accepts and keep every
  * other line as written. Returns the new text plus the ids removed and kept; the
@@ -210,15 +161,14 @@ export function removeRows(
   const removed: string[] = []
   const kept: string[] = []
   for (const block of blocks) {
-    const id = blockId(block)
+    const first = block.lines[0] ?? ''
+    const id = entryId(first)
     if (id === null) {
       remaining.push(block)
       continue
     }
-    const { body, trivia } = splitTrailingTrivia(block.lines)
-    if (shouldRemove(id, body.join('\n').trimEnd())) {
+    if (shouldRemove(id, block.lines.join('\n').trimEnd())) {
       removed.push(id)
-      if (trivia.some(line => line.trim() !== '')) remaining.push({ lines: trivia.filter(line => line.trim() !== '') })
       continue
     }
     kept.push(id)
diff --git b/packages/bizsim-pack/scripts/bsim/env.ts a/packages/bizsim-pack/scripts/bsim/env.ts
index 8326deeb..85e773f0 100644
--- b/packages/bizsim-pack/scripts/bsim/env.ts
+++ a/packages/bizsim-pack/scripts/bsim/env.ts
@@ -193,21 +193,6 @@ export function readProfilePatch(home: string, profile: string = DEFAULT_PROFILE
 
 /** Replace the profile patch atomically, keeping its mode. */
 export function writeProfilePatch(file: string, text: string): void {
-  let component = path.resolve(file)
-  for (let depth = 0; depth < 4; depth += 1) {
-    let stat: fs.Stats | null = null
-    try {
-      stat = fs.lstatSync(component)
-    } catch (error) {
-      if (errorCodeOf(error) !== 'ENOENT') throw error
-    }
-    if (stat?.isSymbolicLink()) {
-      throw new Error(`refusing to write the profile patch through a symbolic link: ${component}`)
-    }
-    const parent = path.dirname(component)
-    if (parent === component) break
-    component = parent
-  }
   let mode = 0o644
   try {
     mode = fs.statSync(file).mode & 0o777
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[scripts/bsim/env.ts](../../packages/bizsim-pack/scripts/bsim/env.ts#L195)（`writeProfilePatch`）· [scripts/bsim/profile-patch.ts](../../packages/bizsim-pack/scripts/bsim/profile-patch.ts)
- 永久回归落点：`tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: profile patch preserves sibling rows and comments while refusing symlink ancestry
