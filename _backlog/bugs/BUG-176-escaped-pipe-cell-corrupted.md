---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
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

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/document.mjs`。同类位置：
[BUG-164](BUG-164-html-comment-content-satisfies-gate.md) 的 table/comment
解析。
