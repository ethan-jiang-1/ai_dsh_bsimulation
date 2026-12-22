---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-gate-placeholder
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-979-zero-width-space-placeholder-bypass: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-979: Zero-width space (`\u200b`) bypasses `isPlaceholderText()` and `writeBrief` → `checkBrief`

## 症状

在占位符前或后插入不可见的零宽空格 `\u200b` 后，`isPlaceholderText()` 全部返回 `false`；将 `brief.call.owner` 设为 `"待定\u200b"` 可完整穿透 `validateBrief`、`writeBrief` 与 `runGate(dir, 'brief')`（全部返回 `ok: true`）。

## 根因

`packages/bizsim-pack/src/lib/document.ts` 的 `isPlaceholderText()` 仅依赖 `String.prototype.trim()`，不会剥离 `\u200b` 等零宽格式字符，且 `BARE_PLACEHOLDER` 使用 `^...$` 全串锚定，导致一个不可见字符就能让所有中英文占位符与纯零宽字符串逃逸校验。（英文 `"TBD\u200b"` 仅因 `brief-core.ts` 另有 `INLINE_PLACEHOLDER = /\b(?:TBD|TODO)\b/i` 侥幸拦住，中文 `"待定\u200b"` 端到端全绿。）

Boundary：正常的含中英文内容及合法标点文本必须不受影响。

## 复现

1. 直接调用 `isPlaceholderText`：
   - `isPlaceholderText("待定\u200b")` → 观察：`false`（预期：`true`）
   - `isPlaceholderText("TBD\u200b")` → 观察：`false`（预期：`true`）
   - `isPlaceholderText("\u200bTBD")` → 观察：`false`（预期：`true`）
   - `isPlaceholderText("\u200b")` → 观察：`false`（预期：`true`）
2. 端到端 brief 往返：将有效 `assessment/DECISION.json` 的 `call.owner` 改为 `"待定\u200b"`：
   - `writeBrief(dir)` → 观察：`ok=true`（预期：`ok=false`）
   - `runGate(dir, 'brief')` → 观察：`ok=true, errors=[]`（预期：`ok=false`）

## 本该红的检查

`tests/lib/gates/bilingual-gates.spec.ts` 与 `round4-field-semantics.spec.ts` 仅测了普通空白与 ASCII 标点，未测零宽字符（`\u200b`/`\u200c`/`\u200d`/`\ufeff`）。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的占位符校验必须复用统一语义且覆盖所有必填列与多行正文块，避免以单列或单行非空蒙混过关。
- 同组: `BUG-973`, `BUG-974`, `BUG-979`

## 修好判据

- 永久回归: `tests/lib/gates/bilingual-gates.spec.ts` :: `isPlaceholderText and brief gate reject zero-width padded placeholders`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/bilingual-gates.spec.ts -t "isPlaceholderText and brief gate reject zero-width padded placeholders"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/bilingual-gates.spec.ts -t "isPlaceholderText and brief gate reject zero-width padded placeholders"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-979-zero-width-space-placeholder-bypass` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/document.ts a/packages/bizsim-pack/src/lib/document.ts
index f847607b..c9feec14 100644
--- b/packages/bizsim-pack/src/lib/document.ts
+++ a/packages/bizsim-pack/src/lib/document.ts
@@ -345,16 +345,8 @@ export function scanStructure(lines: readonly string[]): {
         visible[index] = ''
       } else {
         const tail = stripComments(line.slice(end + 3))
+        visible[index] = tail.text
         inComment = tail.open
-        const tailFence = !inComment ? tail.text.match(/^\s*(?:(`{3,})([^`]*)|(~{3,})(.*))$/) : null
-        if (tailFence) {
-          const fence = tailFence[1] ?? tailFence[3] ?? ''
-          openFence = { char: fence[0] ?? '`', length: fence.length, index }
-          fences[index] = true
-          visible[index] = tail.text
-        } else {
-          visible[index] = tail.text
-        }
       }
       continue
     }
@@ -367,14 +359,6 @@ export function scanStructure(lines: readonly string[]): {
       continue
     }
     const stripped = stripComments(line)
-    if (stripped.touched && !stripped.open) {
-      const tailFence = stripped.text.match(/^\s*(?:(`{3,})([^`]*)|(~{3,})(.*))$/)
-      if (tailFence) {
-        const fence = tailFence[1] ?? tailFence[3] ?? ''
-        openFence = { char: fence[0] ?? '`', length: fence.length, index }
-        fences[index] = true
-      }
-    }
     visible[index] = stripped.text
     if (stripped.touched) comments[index] = true
     if (stripped.open) inComment = true
@@ -417,10 +401,8 @@ const TRAILING_PLACEHOLDER_PUNCT = /[.!?;,。！？；，…]+$/g
  * without rejecting concrete prose that merely uses words like "pending" or
  * "as needed".
  */
-const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g
-
 export function isPlaceholderText(value: unknown): boolean {
-  const trimmed = asText(value).replace(ZERO_WIDTH_RE, '').trim()
+  const trimmed = asText(value).trim()
   if (trimmed === '') return true
   if (BARE_PLACEHOLDER.test(trimmed)) return true
   const unbulleted = trimmed.replace(/^[-*]\s+/, '').trim()
```

## 修复关联

- `packages/bizsim-pack/src/lib/document.ts` (`isPlaceholderText`, `BARE_PLACEHOLDER`)
- `packages/bizsim-pack/src/lib/brief-core.ts`
- `packages/bizsim-pack/src/lib/brief-render.ts`
