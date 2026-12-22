---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-document-grammar
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-978-document-comment-close-fence-open-desync: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-978: `document.ts` `scanStructure()` desyncs HTML comment close and fence open on the same line

## 症状

在同一行闭合 HTML 注释并开启代码块围栏（`--> ``` `）时，`parseDocument()` 翻转了后续文档的围栏极性：围栏内的伪造标题 `## Fake section` 被解析为真实 section，而真正的闭合围栏 ```` ``` ```` 反被当作新开的未闭合围栏报 `G4`。

## 根因

`packages/bizsim-pack/src/lib/document.ts` 的 `scanStructure()` 在 `if (inComment)` 分支遇到 `commentClose(line)` 后，仅对剩余文本调用 `stripComments(line.slice(end + 3))` 并写入 `visible[index]`，没有检查 `tail.text` 是否同时开启了 fenced code block，导致 `openFence` 状态未置位。

Boundary：单纯在注释内出现的围栏标记（未先闭合注释）仍须被忽略；普通行内代码 span 里的 `<!--`/`-->` 语义保持不变。

## 复现

对以下文本执行 `parseDocument(sample)`：

```markdown
# Title
<!-- comment
--> ```
## Fake section
not real
```

## Real section
real text
```

- 观察：
  - `sections: ['Fake section']`
  - `issues: [{ rule: 'G4', message: 'fence opened at line 6 is never closed' }]`
  - `fences: [false, false, false, false, false, true, true, true, true]`
- 预期：
  - `sections: ['Real section']`
  - `issues: []`
  - 第 2–5 行处于围栏内（`fences[3] === true`）。

## 本该红的检查

`tests/lib/gates/grammar-combinatorial.spec.ts` 与 `grammar-corpus.spec.ts` 未覆盖“同行先闭合 HTML 注释再开启代码围栏”的组合状态转换。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/grammar-combinatorial.spec.ts` :: `scanStructure opens a fence starting after an HTML comment closes on the same line`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/grammar-combinatorial.spec.ts -t "scanStructure opens a fence starting after an HTML comment closes on the same line"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/grammar-combinatorial.spec.ts -t "scanStructure opens a fence starting after an HTML comment closes on the same line"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-978-document-comment-close-fence-open-desync` (reverse patch embedded below)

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

- `packages/bizsim-pack/src/lib/document.ts` (`scanStructure`, `stripComments`)
- `tests/lib/gates/grammar-combinatorial.spec.ts`
