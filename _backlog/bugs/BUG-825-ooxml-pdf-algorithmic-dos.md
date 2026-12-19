---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-825: OOXML 与 PDF 算法复杂度 DoS 三联（立方递归、引用放大、二次方 ReDoS）

## 症状

BP 解析服务抗畸形输入可用性。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

嵌套 `mc:AlternateContent` 呈 $O(n^3)$（深度 250/500/1000 耗时 52.5→339→2454.1 ms，且自闭合标签导致 Choice+Fallback 重复输出）；500 个重复 `sldId` 从 1,739 B 膨胀到 5,007,891 字符；300 个重复 sheet 从 2,090 B 膨胀到 608,889 字符；DOCX `<!--` 与 PDF `1 0 obj ` 均呈二次方 ReDoS。

定位：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L451)（`extractPptxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-16 [P0] cubic(250/500/1000ms)=[52.5,339,2454.1] fallbackDup=true pptx=1739B->5007891ch xlsx=2090B->608889ch redosDocx=[9.6,37.8,253] redosPdf=[16.3,70.2,272.7]`。
```

## 本该红的检查

- 现有 ingest / session-log / ooxml / pdf 测试只覆盖正常样本，缺 `maxOutputLength`、资源放大或畸形编码的预算断言；旧实现能正常跑完，未变红。
- 修就绪时须先在建议泳道（`tests/lib/run/ingest-pdf.e2e.ts / tests/lib/run/ingest-ooxml.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C4（解析器资源上限与无损提取）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L451)（`extractPptxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts#L1019)（`extractPdfText`）
- 建议修复泳道：`tests/lib/run/ingest-pdf.e2e.ts / tests/lib/run/ingest-ooxml.e2e.ts`（待修时落盘）。
