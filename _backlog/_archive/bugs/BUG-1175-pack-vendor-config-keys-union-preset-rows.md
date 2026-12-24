---
status: 已修
opened: 2026-12-25
severity: P1
source: gate
fix: round8-pack-gate-truth
family: handwritten-yaml-rewrite
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-pack-gate
review_note: pnpm backlog:prove-red BUG-1175-pack-vendor-config-keys-union-preset-rows → RED → GREEN (batch, 2026-12-25)
---

# BUG-1175: vendorWebRowConfigKeys unions preset-internal row ids into the top-level set, rejecting a valid tool-subagent override

## 症状

合法顶层 `- id: tool-subagent` 保留 base config `{provider: spawn, toolName: subagent}`，却被
`checkPack` 报 dropping `modelDiscovery,modelSelection`。这些 key 只存在于 preset 内部的副本
（`web-app/presets/standard.patch.yml` 的 `config.plugins` 里），base 全局行
（`base/cordis.patch.yml`）只有 provider/toolName；`preset-standard` 不是 `group:true`，
它的 config.plugins 是数据不是全局 entry。

```text
### subagent — tool-subagent: vendor key union includes preset-internal copies (false fail on a valid pack)
expected: ok=true (base row config preserved) — but checkPack returns ok=false
observed: ok=false
  … drops upstream key(s) modelDiscovery, modelSelection …
```

## 根因

`checks/gates/pack.ts` 的 `vendorWebRowConfigKeys` 对 preset patch 文件跑
`collectRowConfigKeys(..., false)`，`ROW_ID_RE` 不看缩进，按裸 id 合并——preset 内部行混进顶层 id 集合。

owner: `checks/gates/pack.ts`（`vendorWebRowConfigKeys` / `ROW_ID_RE`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts subagent
# actual: observed: ok=false
```

## 本该红的检查

新测试只练 `ui-chat`（无 vendor config、无 preset 同名）；没有顶层 id 与 preset 内部 id 同名的用例。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: handwritten-yaml-rewrite
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `accepts a top-level tool-subagent override that preserves the base config keys`
- 保持绿色: 真正丢 base key 的 override 仍被报错。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "accepts a top-level tool-subagent override that preserves the base config keys" tests/checks/gates/round8-pack-gate-truth.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1175-pack-vendor-config-keys-union-preset-rows` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/checks/gates/pack.ts a/checks/gates/pack.ts
index 88c66966..a31cbfe1 100644
--- b/checks/gates/pack.ts
+++ a/checks/gates/pack.ts
@@ -175,89 +175,6 @@ function vendorWebRowIds(root: string): Set<string> | null {
  * Extract top-level `config:` mapping keys per row `id` from a YAML patch.
  * Used to detect `- id:` wholesale `config` replacement clobbering upstream keys.
  */
-function splitFlowEntries(raw: string): string[] {
-  const parts: string[] = []
-  let depth = 0
-  let quote = ''
-  let current = ''
-  for (let index = 0; index < raw.length; index += 1) {
-    const char = raw[index] ?? ''
-    if (quote) {
-      current += char
-      if (char === quote && raw[index - 1] !== '\\') quote = ''
-      continue
-    }
-    if (char === '"' || char === "'") {
-      quote = char
-      current += char
-      continue
-    }
-    if (char === '{' || char === '[') depth += 1
-    else if (char === '}' || char === ']') depth -= 1
-    if (char === ',' && depth === 0) {
-      parts.push(current)
-      current = ''
-      continue
-    }
-    current += char
-  }
-  if (current.trim()) parts.push(current)
-  return parts
-}
-
-function flowEntryKey(entry: string): { key: string; value: string } | null {
-  let quote = ''
-  let depth = 0
-  for (let index = 0; index < entry.length; index += 1) {
-    const char = entry[index] ?? ''
-    if (quote) {
-      if (char === quote && entry[index - 1] !== '\\') quote = ''
-      continue
-    }
-    if (char === '"' || char === "'") {
-      quote = char
-      continue
-    }
-    if (char === '{' || char === '[') depth += 1
-    else if (char === '}' || char === ']') depth -= 1
-    if (char === ':' && depth === 0) {
-      const key = entry.slice(0, index).trim().replace(/^['"]|['"]$/g, '')
-      if (!/^[A-Za-z0-9_.-]+$/.test(key)) return null
-      return { key, value: entry.slice(index + 1).trim() }
-    }
-  }
-  return null
-}
-
-/** Keys of a flow-style mapping body (`{ a: 1, b: { c: 2 } }` → a, b). */
-function flowMapKeys(body: string): string[] {
-  const keys: string[] = []
-  for (const entry of splitFlowEntries(body)) {
-    const parsed = flowEntryKey(entry)
-    if (parsed) keys.push(parsed.key)
-  }
-  return keys
-}
-
-const blockScalarHead = (line: string): boolean =>
-  BLOCK_SCALAR_HEADER_RE.test(line) || /^-\s*[|>](?:[+-]\d*|\d+[+-]?)?\s*(?:#.*)?$/.test(line)
-
-/**
- * A `- id:` entry is a row only when its list parent is a top-level `- insert:`
- * group or it is top-level itself; a `- id:` inside a `config.plugins` list is
- * data, not a row. The nearest lower-indent line tells the two apart: a list
- * continuation follows a `- ` item, a nested value follows a mapping key.
- */
-function isRowLevelEntry(lines: readonly string[], index: number, indent: number): boolean {
-  for (let k = index - 1; k >= 0; k -= 1) {
-    const line = lines[k] ?? ''
-    const trimmed = line.trim()
-    if (trimmed === '' || trimmed.startsWith('#')) continue
-    if (line.length - line.trimStart().length < indent) return /^\s*-\s/.test(line)
-  }
-  return true
-}
-
 function collectRowConfigKeys(patchText: string, topLevelOnly: boolean): Map<string, Set<string>> {
   const result = new Map<string, Set<string>>()
   const lines = patchText.split(/\r?\n/)
@@ -265,36 +182,11 @@ function collectRowConfigKeys(patchText: string, topLevelOnly: boolean): Map<str
   for (let i = 0; i < lines.length; i += 1) {
     const rawLine = lines[i] ?? ''
     const match = rowPattern.exec(rawLine)
-    if (!match?.[1]) {
-      // Flow-style row: `- { id: session-query-sqlite, config: { path: ':memory:' } }`
-      if (topLevelOnly ? !/^-\s*\{/.test(rawLine) : !/^\s*-\s*\{/.test(rawLine)) continue
-      const flowIndent = rawLine.length - rawLine.trimStart().length
-      if (!topLevelOnly && !isRowLevelEntry(lines, i, flowIndent)) continue
-      const inner = rawLine.trim().replace(/^-\s*\{/, '').replace(/\}\s*(?:#.*)?$/, '')
-      let flowId = ''
-      let flowHasConfig = false
-      const flowKeys = new Set<string>()
-      for (const entry of splitFlowEntries(inner)) {
-        const parsed = flowEntryKey(entry)
-        if (!parsed) continue
-        if (parsed.key === 'id') flowId = parsed.value.trim().replace(/^['"]|['"]$/g, '')
-        if (parsed.key === 'config') {
-          flowHasConfig = true
-        }
-        if (parsed.key === 'config' && parsed.value.startsWith('{') && parsed.value.endsWith('}')) {
-          for (const key of flowMapKeys(parsed.value.slice(1, -1))) flowKeys.add(key)
-        }
-      }
-      if (flowId && flowHasConfig) result.set(flowId, flowKeys)
-      continue
-    }
+    if (!match?.[1]) continue
     const id = match[1]
     const rowIndent = rawLine.length - rawLine.trimStart().length
-    if (!topLevelOnly && !isRowLevelEntry(lines, i, rowIndent)) continue
     let configIndent: number | null = null
     let keyIndent: number | null = null
-    let scalarIndent: number | null = null
-    let sawConfig = false
     const keys = new Set<string>()
     for (let j = i + 1; j < lines.length; j += 1) {
       const line = lines[j] ?? ''
@@ -302,53 +194,29 @@ function collectRowConfigKeys(patchText: string, topLevelOnly: boolean): Map<str
       if (trimmed === '' || trimmed.startsWith('#')) continue
       const indent = line.length - line.trimStart().length
       if (indent <= rowIndent) break
-      if (scalarIndent !== null) {
-        if (indent > scalarIndent) continue
-        scalarIndent = null
-      }
       if (configIndent === null) {
-        if (blockScalarHead(trimmed)) {
-          scalarIndent = indent
-          continue
-        }
-        const cfg = /^(['"]?)config\1\s*:\s*(.*)$/.exec(trimmed)
-        if (!cfg) continue
-        sawConfig = true
-        const rest = (cfg[2] ?? '').replace(/\s+#.*$/, '').trim()
-        if (rest === '') {
+        if (/^config\s*:\s*(?:#.*)?$/.test(trimmed)) {
           configIndent = indent
-          continue
-        }
-        if (rest.startsWith('{')) {
-          const end = rest.lastIndexOf('}')
-          for (const key of flowMapKeys(rest.slice(1, end >= 0 ? end : undefined))) keys.add(key)
-          break
         }
         continue
       }
       if (indent <= configIndent) break
       if (trimmed.startsWith('-')) {
-        if (keyIndent === null) {
-          // the config value itself is a list, not a mapping
-          keys.clear()
-          break
-        }
-        // A list-valued field inside a mapping config (e.g. preset-standard
-        // plugins); its entries may be indented at key level (zero-indent list).
-        continue
+        // group entry list, not a mapping config
+        keys.clear()
+        break
       }
       if (keyIndent === null) keyIndent = indent
       if (indent === keyIndent) {
         const km = /^['"]?([A-Za-z0-9_.-]+)['"]?\s*:/.exec(trimmed)
         if (km?.[1]) keys.add(km[1])
       }
-      if (blockScalarHead(trimmed)) scalarIndent = indent
     }
-    // Rows apply in order: the last row that carries a `config` wins. A row
-    // without a `config` field leaves the previous row's config untouched (the
-    // host only replaces config when the patch actually carries it). A carried
-    // empty config still replaces, so an empty key set is a real clobber.
-    if (sawConfig) result.set(id, keys)
+    if (keys.size > 0) {
+      const existing = result.get(id) ?? new Set<string>()
+      for (const k of keys) existing.add(k)
+      result.set(id, existing)
+    }
   }
   return result
 }
diff --git b/checks/gates/zero-approval.ts a/checks/gates/zero-approval.ts
index 082cc327..9b8bd353 100644
--- b/checks/gates/zero-approval.ts
+++ a/checks/gates/zero-approval.ts
@@ -19,7 +19,7 @@ const SCAN_TOKENS: readonly string[] = [
 ]
 
 const SCAN_PATTERNS: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
-  { label: 'approval: never', re: /\b['"]?approval\b['"]?\s*:\s*['"]?never['"]?\b/i },
+  { label: 'approval: never', re: /\bapproval\s*:\s*['"]?never['"]?\b/i },
   { label: 'permissionMode bypass', re: /\bpermissionMode\s*[:=]\s*['"]?(?:danger|bypass|full-access)/i },
 ]
 
```

## 修复关联

- `checks/gates/pack.ts`
- 来源：Round 8 gate-regressions hunter。
- 回归: `tests/checks/gates/round8-pack-gate-truth.test.ts`
