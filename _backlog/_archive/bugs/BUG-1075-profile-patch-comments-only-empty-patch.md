---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-profile-patch-yaml
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: backlog:prove-red BUG-1075-profile-patch-comments-only-empty-patch RED -> GREEN (30/30 batch verified at 88186969); independent review APPROVED by f8aebb69 + delta 3434cba0
---

# BUG-1075: removeRows / uninstall --legacy-rows emits comments-only cordis.patch.yml breaking DSH boot

## 症状

Removing the sole remaining block row when it carries a trailing comment writes a comments-only `cordis.patch.yml` without `[]`. Upstream DSH boot rejects non-array overlays with `must be a top-level YAML array of loader patch entries`.

## 根因

`packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`removeRows`, `joinRows`, `splitTrailingTrivia`) pushes `{ lines: trivia }` into `remaining`; `joinRows` treats the comment text as truthy and omits `[]`. Boundary: non-empty remaining rows and user comments are preserved.

## 复现

- `removeRows("- id: ui-trajectory\n  disabled: true\n# user trailing comment\n", id => id === "ui-trajectory")` → `{"text":"# user trailing comment\n","removed":["ui-trajectory"],"kept":[]}`
- `uninstall.run({ flags: { home, "legacy-rows": true, json: true } })`: exit `0`, writes `"# user comment kept here\n"`.

## 本该红的检查

`profile-patch` 与 `uninstall --legacy-rows` 测试未用 `vendor/dsh` `parseEntryYaml` 校验删空后含尾注文件的合法性。

## 修复编组

- 编组: cluster
- 共同契约: `scripts/bsim/profile-patch.ts` must parse and serialize `cordis.patch.yml` consistently with upstream `vendor/dsh` YAML array overlay contracts.
- 同组: BUG-1075, BUG-1076, BUG-1077

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `emits empty flow array when removeRows strips all entries leaving only comments`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "emits empty flow array when removeRows strips all entries leaving only comments" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1075-profile-patch-comments-only-empty-patch`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/profile-patch.ts a/packages/bizsim-pack/scripts/bsim/profile-patch.ts
index 2f9dcd51..91b6418d 100644
--- b/packages/bizsim-pack/scripts/bsim/profile-patch.ts
+++ a/packages/bizsim-pack/scripts/bsim/profile-patch.ts
@@ -72,16 +72,14 @@ function splitLines(patch: unknown): string[] {
 }
 
 function flowWorkspaceRow(patch: unknown): boolean {
-  const text = splitLines(patch)
-    .map(line => (line.trim().charAt(0) === '#' ? '' : line))
-    .join('\n')
-  return /^\s*-\s*\{[^}]*?\bid\s*:\s*['"]?workspace-controller\b/m.test(text)
+  return splitLines(patch)
+    .some(line => /^\s*-\s*\{[^\n]*\bid\s*:\s*['"]?workspace-controller\b/.test(line))
 }
 
 function nonEmptyFlowArray(patch: unknown): boolean {
   const text = splitLines(patch)
     .map(line => line.trim())
-    .filter(line => line && line !== '---' && line !== '...' && !line.startsWith('#')) // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
+    .filter(line => line && !line.startsWith('#')) // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
     .join('\n')
   return text.startsWith('[') && text !== '[]' && !text.startsWith('[]')
 }
@@ -110,10 +108,8 @@ function splitRows(patch: unknown): { readonly head: string[]; readonly blocks:
 function blockTopFields(block: RawBlock): Map<string, string> {
   const entries: Array<{ readonly indent: number; readonly text: string }> = []
   const first = block.lines[0] ?? ''
-  const dashMatch = /^(\s*-\s*)/.exec(first)
-  const inlineIndent = dashMatch?.[1]?.length ?? 2
   const inline = first.replace(/^\s*-\s?/, '').trim()
-  if (inline !== '') entries.push({ indent: inlineIndent, text: inline })
+  if (inline !== '') entries.push({ indent: 2, text: inline })
   for (let index = 1; index < block.lines.length; index += 1) {
     const line = block.lines[index] ?? ''
     const text = line.trim()
@@ -139,31 +135,9 @@ function blockId(block: RawBlock): string | null {
 }
 
 function blockDocumentsDirectory(block: RawBlock): string | null {
-  const top = blockTopFields(block).get('documentsdirectory')
-  if (top !== undefined) return stripScalar(top)
-  let inConfig = false
-  let configIndent = -1
-  let childIndent = -1
-  for (let i = 1; i < block.lines.length; i += 1) {
-    const raw = block.lines[i] ?? ''
-    const text = raw.trim()
-    if (text === '' || text.charAt(0) === '#') continue
-    const indent = indentation(raw)
-    if (!inConfig) {
-      if (/^config\s*:\s*$/.test(text)) {
-        inConfig = true
-        configIndent = indent
-      }
-      continue
-    }
-    if (indent <= configIndent) {
-      inConfig = false
-      childIndent = -1
-      continue
-    }
-    if (childIndent < 0) childIndent = indent
-    if (indent !== childIndent) continue
-    const match = /^documentsDirectory\s*:\s*(.*)$/.exec(text)
+  for (const line of block.lines) {
+    const inline = line.replace(/^\s*-\s?/, '').trim()
+    const match = /^documentsDirectory\s*:\s*(.*)$/.exec(inline)
     if (match) return stripScalar(match[1])
   }
   return null
@@ -207,11 +181,7 @@ function joinRows(head: readonly string[], blocks: readonly RawBlock[]): string
   const body = blocks.map(block => block.lines.join('\n').trimEnd()).filter(Boolean).join('\n\n')
   // An emptied patch must stay a top-level array: the host refuses a comments-only
   // overlay with "must be a top-level YAML array of loader patch entries".
-  const hasEntry = blocks.some(block => block.lines.some(line => /^-\s|^-$/.test(line.trim())))
-  if (!body || !hasEntry) {
-    const combined = [header, body].filter(Boolean).join('\n')
-    return `${combined ? `${combined}\n` : ''}[]\n`
-  }
+  if (!body) return `${header ? `${header}\n` : ''}[]\n`
   return `${header ? `${header}\n\n` : ''}${body}\n`
 }
 
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`removeRows`, `joinRows`)
- `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts` (`uninstall.run`)
- 来源：Round 7 Hunter #2。
