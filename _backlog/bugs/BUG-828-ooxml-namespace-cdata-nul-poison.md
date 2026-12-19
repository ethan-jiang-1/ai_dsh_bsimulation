---
status: 修就绪
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-bounded-untrusted-parsing
family: bounded-untrusted-parsing
---

# BUG-828: `ingest-ooxml.ts` 忽略命名空间前缀 XLSX、泄漏 CDATA 并允许 NUL 字节毒化 `BP.md`

## 症状

`ingestToInbox` 产物应可直接交给 `bsim init --inbox`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`<x:worksheet>` 返回空 Markdown；DOCX CDATA 原始标记被泄漏且实体被局部解码；含 `\x00` 的 CSV 被摄入写入 `BP.md` 与 `extracted/02-notes.md`，导致下游 `initRun` 拒绝执行。

定位：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C4` — 解析器资源上限与无损提取。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-19 [P1] nsXlsx={"markdown":"","sheetCount":1} cdata="<![CDATA[Margin < 20% & Revenue > $10M]]>\n" csvHasNul=true bpHasNul=true initErr="BP.md appears to be a binary document..."`。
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

- 永久回归: `tests/lib/round1-untrusted-input-containment.spec.ts` :: OOXML prefixed namespaces, CDATA, and NUL-bearing CSV are handled without poisoning init
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L581)（`extractXlsxMarkdown`）· [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts#L317)（`extractDocxMarkdown`）
- 永久回归落点：`tests/lib/round1-untrusted-input-containment.spec.ts` :: OOXML prefixed namespaces, CDATA, and NUL-bearing CSV are handled without poisoning init
