---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
---

# BUG-182: a commented-out heading creates a duplicate or steals the following table

## 症状

在有效 BASIS.md 顶部放 `<!--\n## Basis Items\n-->`，basis gate 红：
`G8: heading "Basis Items" appears more than once at the same level`。在
`## Basis Items` 和它的表之间放 `<!--\n## Notes\n-->`，basis gate 红：
`missing ## Basis Items table`——表被算到 phantom `## Notes` 下。一个自然的
“把旧 block 注释掉”编辑会让有效文档失败，或者让表从 required section 里消失。

## 根因

[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的
`parseDocument`/`sectionAt` 没有 HTML comment 状态：注释里的 heading 进入
`sections`，注释里的 heading 还会接管后面的 table。owner：
`packages/bizsim-pack/src/lib/document.mjs`。boundary：真正的 heading/table
不变；fenced code 不变；注释里的 heading/table 必须不可见。证伪：注释掉的
heading 不影响 G8/table ownership，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`：
`C2-basis-comment-duplicate-heading` → G8；
新增的 `C8`（`<!--\n## Notes\n-->` between heading/table）→ missing table。
证据在 `.../parsers/artifacts/`。

## 本该红的检查

G8 duplicate sibling headings、G6 table ownership；comments 应像 fenced code
一样不参与结构。现有
[document.spec.mjs](../../tests/lib/method/document.spec.mjs) 只有
`<!-- corpus: ... -->` 指令，没有内容注释 fixture。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-164（the grammar sees only visible structure）
- 同组: BUG-164-html-comment-content-satisfies-gate（primary）

## 修好判据

- 永久回归: `tests/lib/method/document.spec.mjs` :: `a commented-out heading is invisible to G8 and table ownership`
  同时保持真正 duplicate、fenced code、table ownership。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/document.mjs`。同类位置：
[BUG-164](BUG-164-html-comment-content-satisfies-gate.md) 的注释内容被当正文。
