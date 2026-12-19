# Proposal: 2026-12-20-bounded-untrusted-parsing

## Why

Round 1 动态审计发现 6 个 Untrusted-input parser 池的缺陷：zstd 会话日志在 588 B 压缩输入上无界膨胀到 16 MiB；PDF CMap bfrange 枚举 409,700 个 Map 条目且 Flate+ASCII85 打爆 node:number[]；OOXML `mc:AlternateContent` 立方爆炸、重复 slide/sheet id 放大与 `<!--` / `1 0 obj ` 二次方 ReDoS；export ZIP 的 50 个重叠条目变成 50 个 session 且 v3/v4 重复计数、漏 `assistant/attempt`、`toString` 原型污染；PDF 正文被 Info 字典的 `stream` 字面量吞掉、CJK bfrange 截断 4096、UTF-16BE 多码元错误；OOXML prefixed namespace、CDATA 与 NUL CSV 产出的 BP 在下游 init 报 binary。共同规则：**每一个 untrusted input 解码器都有固定预算，且对 well-formed 输入保持无损与结构正确。**

## 可观察断言

- 入口: `readSessionTailText`/`readSessionHeader`、`extractPdfText`、`extractDocxMarkdown`/`extractPptxMarkdown`/`extractXlsxMarkdown`、`diagnoseExportZip`、`ingestToInbox`。
- 看到: 恶意压缩/嵌套/重复条目在预算内失败或截断；合法 CJK/UTF-16 PDF、Choice-only 与 namespaced/CDATA/NUL 输入输出与输入合同一致。
- 反例: 把 `maxOutputLength` 去掉、把 CMap range 改回枚举、恢复 `matchAll` lazy object regex / old unwrap recursion / unnormalized CSV，对应命名回归会先红。

## What Changes

- `session-log.ts` 的所有 zstd 解压经过 bounded helper（tail/header 各自上限）；`readSessionTailText` 不再脱离窗口。
- `ingest-pdf.ts` 将 bfrange 连续映射存为懒范围、修复多码元目标、把 Info 字典里的 `stream` 字面量排除在对象分词之外，并对 ASCII85 输出预分配 Buffer、过滤链总大小 fail closed；同时移除 PDF 对象预扫描的 lazy regex ReDoS。
- `ingest-ooxml.ts` 线性化 XML comment stripping、限制 AlternateContent 嵌套深度且带 Choice 时不再 Fallback、去重 slide/sheet 目标，XLSX namespace prefix/CDATA 正确解析；CSV 经 binary-safe UTF-8 校验，NUL 在 ingest 阶段被跳过不再污染 BP.md。
- `trajectory-diagnose.ts` 拒绝重叠 ZIP 条目与过大 entry 总数/总量，v3/v4 高 generation 去重，计入 `assistant/attempt` 的 usage，tool/error count 仅写 own property。
- 明确不做：新的文本抽取算法或 UI 展示；containment/path 边界是 `2026-12-20-untrusted-case-containment`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/case-archive.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/src/lib/case-tar.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- Compatibility: 保留有效文档文本/条目计数与新格式；仅对超限或畸形输入 fail closed。
- Acceptance: 6 条 parsed-bound 回归，以及 ingest/session-log/trajectory/case 既有套件。

## Decomposition

- source_issue: `BUG-823-session-log-zstd-decompression-bomb`
- change_count: 1
- this_change: none
- carried_issues: `BUG-824-pdf-cmap-bfrange-map-explosion`, `BUG-825-ooxml-pdf-algorithmic-dos`, `BUG-826-export-zip-diagnose-bomb-and-prototype`, `BUG-827-pdf-silent-text-loss-cjk-utf16`, `BUG-828-ooxml-namespace-cdata-nul-poison`
- why_this_many: One parser-budget rule: every untrusted document/archive/session decoder is bounded, linear in its input class, and lossless for well-formed data.
- not_split_because: six cards feed the same intake/evidence parser pipeline and share the boundary-triggering corpus; splitting them would duplicate the same budget model and test harness.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.ts`
- seam: state
- bounded question: Does every untrusted input decoder obey a fixed budget while preserving valid text structure?
- adjacent contracts: `run/lifecycle`, `run/evidence`
- evidence seam: `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- not in scope: contained path canonicalization and archive import/restore leaves
- triggered policies: `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.ts`
- discovery entry: `openspec/specs/run/evidence/spec.md`
- earliest capture layer: `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
