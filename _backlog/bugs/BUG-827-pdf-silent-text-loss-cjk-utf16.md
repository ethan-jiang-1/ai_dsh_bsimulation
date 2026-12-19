---
status: 修就绪
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-bounded-untrusted-parsing
family: bounded-untrusted-parsing
---

# BUG-827: `ingest-pdf.ts` 静默丢内容与 CJK / UTF-16BE 编码损坏

## 症状

有效 PDF 商业计划书不得静默误判为扫描件或损坏中文/多码元字符。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

非锚定 `stream\n` 误匹配 Info 字典中的 `"Revenue stream\nAnalysis"` 吞没正文返回 `scanned_pdf(0ch)`；CJK `beginbfrange` 在 4096 处截断导致丢字；多码元 UTF-16BE 目标 `<00414E00>` 被错误解码为 `"AN"` 而非 `"A一"`。

定位：[ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-18 [P1] swallow=scanned_pdf(0ch) cjk="一利产品客" vs "一市户融资盈利营收产品客" uni16="AN"(expected "A一")`。
```

## 本该红的检查

- 现有 ingest / session-log / ooxml / pdf 测试只覆盖正常样本，缺 `maxOutputLength`、资源放大或畸形编码的预算断言；旧实现能正常跑完，未变红。
- 修就绪时须先在建议泳道（`tests/lib/run/ingest-pdf.e2e.ts / tests/lib/run/ingest-ooxml.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Untrusted documents, archives, and session logs are decoded through bounded readers: output stays within the parser budget, never amplifies unbounded, and well-formed text is preserved.
- 同组: BUG-823-session-log-zstd-decompression-bomb, BUG-824-pdf-cmap-bfrange-map-explosion, BUG-825-ooxml-pdf-algorithmic-dos, BUG-826-export-zip-diagnose-bomb-and-prototype, BUG-827-pdf-silent-text-loss-cjk-utf16, BUG-828-ooxml-namespace-cdata-nul-poison
- 不并组: BUG-821, BUG-822, BUG-829（untrusted-case-containment）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/round1-untrusted-input-containment.spec.ts` :: PDF extraction keeps CJK ranges, UTF-16 targets, and a literal stream title
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）
- 永久回归落点：`tests/lib/round1-untrusted-input-containment.spec.ts` :: PDF extraction keeps CJK ranges, UTF-16 targets, and a literal stream title
