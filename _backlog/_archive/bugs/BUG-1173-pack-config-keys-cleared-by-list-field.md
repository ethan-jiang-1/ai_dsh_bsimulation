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
review_note: backlog:prove-red BUG-1173-pack-config-keys-cleared-by-list-field RED -> GREEN (batch 7/7 at 475b8b83); pack-gate suite 9 passed, framework/zero-approval 83 passed, typecheck PASS, verify:fast PASS; independent review APPROVED (must-fix closed).
---

# BUG-1173: collectRowConfigKeys clears a row's keys at the first list-valued config field: preset-standard clobber passes checkPack

## 症状

pack 顶层 patch 用 `{ id: lead }` 整块替换 `preset-standard` 的 `config`，丢掉 vendor 的
`order` / `plugins`，`checkPack` 却返回 `ok=true`（本应报新的 “config wholesale and drops upstream
key(s)”）。vendor 真值（`vendor/dsh/packages/bundle/web-app/presets/standard.patch.yml`）里
`preset-standard.config = {id, order, plugins}`，`plugins` 是普通 list-valued 字段。

```text
### preset — preset-standard: a config with a list-valued field clears all its vendor keys (false pass)
expected: ok=false (dropped id/order/plugins) — but checkPack returns ok=true
observed: ok=true
```

## 根因

`checks/gates/pack.ts` 的 `collectRowConfigKeys` 在 config block 遇到任何 trimmed 以 `-` 开头的行就
`keys.clear(); break`，以为 YAML list 是 “group entry list, not a mapping config”；但
`preset-standard.config.plugins` 是 mapping config 里的数组字段。clear 后 `keys.size===0`，
结果 map 没有该 id，`vendorWebRowConfigKeys` 无 upstream keys，循环跳过。边界：config 无数组字段的
block-style 行仍会被抓（control 仍 ok=false）。

owner: `checks/gates/pack.ts`（`collectRowConfigKeys`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/fixture.mts preset
# actual: observed: ok=true
```

## 本该红的检查

新 `framework.test.ts` 的 clobber 测试只用 `ui-chat`（config 无 list 字段）；没有 list-valued config。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: handwritten-yaml-rewrite
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `rejects a preset-standard config clobber whose plugins list clears the key set`
- 保持绿色: 无数组字段的 clobber 仍被报错。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects a preset-standard config clobber whose plugins list clears the key set" tests/checks/gates/round8-pack-gate-truth.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1173-pack-config-keys-cleared-by-list-field` → RED → GREEN (batch, 2026-12-25)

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
