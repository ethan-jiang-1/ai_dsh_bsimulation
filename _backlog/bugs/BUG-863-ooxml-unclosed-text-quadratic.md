---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-863: OOXML extractInlineText lazy closing-tag regex is O(n²) on unclosed <w:t>

## 症状

一个 1,353 字节的 `.docx`（解压后 800,053 B XML：`<w:document><w:body><w:p>` + `<w:t>`×N + `</w:p></w:body></w:document>`，没有 `</w:t>`）让 `extractDocxMarkdown` 跑 15.9 秒：20k → 239 ms，40k → 1,173 ms，80k → 4,147 ms，160k → 15,868 ms。输入在预算内，但 CPU 二次方。

## 根因

`extractInlineText` 的 `openCloseText` 及同类 `<si>`、`<c>`、`<a:tbl>` 使用 lazy `[\s\S]*?` 闭合标签正则。缺少闭合标签时，每个 `<w:t>` 都向后扫到 XML 末尾才失败，N 个标签 = O(n²)。Round 1 修了 `<!--` 注释扫描与 AlternateContent 递归，但没修这组正则。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-07-docx-unclosed-text-quadratic.ts`

```text
20000=239ms 40000=1173ms 80000=4147ms 160000=15868ms  (docx 1353B / XML 800053B)
```

## 本该红的检查

Round 1 OOXML 回归只覆盖 `<!--` 与深嵌套 AlternateContent；没有未闭合标签的时间缩放用例（该 docx 被 `extractDocxMarkdown` 接受并返回 `\n`）。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `unclosed OOXML inline tags do not scan to EOF per tag`
- 必须保持：合法 DOCX/PPTX/XLSX 文本抽取。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`extractInlineText` / `openCloseText` 及 `<si>`、`<c>`、`<a:tbl>` 路径）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`
