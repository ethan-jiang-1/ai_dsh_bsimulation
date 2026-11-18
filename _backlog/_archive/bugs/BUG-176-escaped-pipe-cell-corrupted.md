---
status: 已修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
review: agent
reviewed: 2026-11-19
reviewer: subagent:39cdf61d-0d75-4071-9eda-25d9dc43635b
review_note: backlog:prove-red BUG-176-escaped-pipe-cell-corrupted RED then GREEN (its own named regression, minimal patch)
---

# BUG-176: a table cell ending in an escaped pipe is corrupted by splitRow

## 症状

`splitRow('| a | b \\|')` 返回 `["a","b \\"]`，期望 `["a","b |"]`。
`table` 读取把 `b \|` 变成 `b \`；一个 cell 的内容被静默改掉。G10 说
“Cells split on unescaped `|`; `\|` is content” 且“a trailing pipe is
optional”，所以这是明确的 parser bug。

## 根因

[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的
`splitRow` 先 `line.trim().replace(/^\|/,'').replace(/\|$/,'')` 去掉外围
pipe，再跑 escape-aware 扫描；如果最后一个字符是 `\|`，outer strip 把用于
escape 的 `|` 当成 trailing pipe 去掉，留下了孤立的 `\`。owner：
`packages/bizsim-pack/src/lib/document.mjs`。boundary：内部 `\|`、转义反斜杠、
普通 trailing pipe 不变；cell 末尾的 `\|` 要保持 `|`。证伪：`splitRow` 返回
`b |`，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-parser.mjs` 的
`P5-escaped-pipes` / `P22-trailing-escape`；最小：
`node -e "import('./packages/bizsim-pack/src/lib/document.mjs').then(m=>console.log(JSON.stringify(m.splitRow('| a | b \\\\|'))))"`
→ `["a","b \\"]`。

## 本该红的检查

G10 的 escaped pipe 规则。现有
[md.spec.mjs](../../tests/lib/method/md.spec.mjs) 和
[document.spec.mjs](../../tests/lib/method/document.spec.mjs) 的 G10 测试只用
内部 `\|`（`| a | b \| c | d |`），没有 trailing `\|`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-164（the grammar sees only visible structure）
- 同组: BUG-164-html-comment-content-satisfies-gate（primary）

## 修好判据

- 永久回归: `tests/lib/method/document.spec.mjs` :: `a cell ending in an escaped pipe keeps the pipe`
  同时保持内部 `\|`、普通 trailing pipe、empty cells。

## 红绿证据

- 先红: `node --test --test-name-pattern="a cell ending in an escaped pipe keeps the pipe" tests/lib/method/document.spec.mjs` -> `splitRow` 丢掉 cell 末尾转义 pipe
- 后绿: 同一命令 -> pass；相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-176-escaped-pipe-cell-corrupted`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/document.mjs b/packages/bizsim-pack/src/lib/document.mjs
index e81ecf7..8cdd343 100644
--- a/packages/bizsim-pack/src/lib/document.mjs
+++ b/packages/bizsim-pack/src/lib/document.mjs
@@ -35,40 +35,17 @@ export function splitRow(line) {
   const cells = [];
   let current = '';
-  let trimmed = line.trim();
-  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
-  // G10: the trailing pipe is the table edge unless an odd run of backslashes
-  // escapes it.
-  if (trimmed.endsWith('|')) {
-    let slashes = 0;
-    for (let back = trimmed.length - 2; back >= 0 && trimmed[back] === '\\'; back -= 1) slashes += 1;
-    if (slashes % 2 === 0) trimmed = trimmed.slice(0, -1);
-  }
-  for (let index = 0; index < trimmed.length; index += 1) {
-    if (trimmed[index] === '\\') {
-      let slashes = 0;
-      while (trimmed[index] === '\\') {
-        slashes += 1;
-        current += '\\';
-        index += 1;
-      }
-      if (trimmed[index] === '|') {
-        if (slashes % 2 === 1) {
-          current += '|';
-          index += 1;
-        } else {
-          cells.push(current.trim());
-          current = '';
-          index += 1;
-        }
-      }
-      index -= 1;
+  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
+  for (let i = 0; i < trimmed.length; i += 1) {
+    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
+      current += '\\|';
+      i += 1;
       continue;
     }
-    if (trimmed[index] === '|') {
+    if (trimmed[i] === '|') {
       cells.push(current.trim());
       current = '';
       continue;
     }
-    current += trimmed[index];
+    current += trimmed[i];
   }
   cells.push(current.trim());
```

## 修复关联

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/method/document.spec.mjs`。本卡的补丁只回退 splitRow 的 parity 扫描，不含 G21/H1/level。
