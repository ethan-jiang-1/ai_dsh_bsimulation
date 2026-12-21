# Proposal: 2026-12-21-round3-untrusted-parser-bounds

## Why

Round 3 动态猎虫新报 10 张卡（BUG-928..937；3 P0、3 P1、4 P2），共享一条规则：

> **每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。**

Round 2 刚把 PDF/OOXML/zstd/tail 的若干条路径线性化/加上预算；本轮是这些新线性化代码自身的相邻边界，以及没被覆盖的 parser 预算面：

- **BUG-928** PDF 重叠 `bfrange` 范围让新索引退回 O(ranges × codes)（同形状 non-overlap 35 ms，overlap 20 s 超时）。
- **BUG-929** PDF CMap 的 `beginbfrange` / `beginbfchar` / `begincodespacerange` 块 regex 在未闭合块上 O(n²)（768 KB → 12.6 s）。
- **BUG-930** PDF 长 bfrange target × codes 放大解码输出：1 MB PDF → 5 亿字符、128 MB heap OOM。
- **BUG-931** `readSessionHeader` 没接 zstd 聚合预算（1 MB 小帧 → 解压 17 GiB，9.5 s）。
- **BUG-932** tail 窗口只找窗口内的帧起点：压缩后 >128 KiB 的合法末帧仍返回空。
- **BUG-933** PDF trailer 扫描 O(stream objects × trailer occurrences)（2.4 MB → 2.4 s）。
- **BUG-934** tar 完整 case-fold 把 host 保留的 `ı` 与 `i` 过碰撞，合法归档被拒。
- **BUG-935** `diagnoseExportZip` 的 128-entry 上限把真实 DSH 导出的 `media/`/`files/` 附件也计入。
- **BUG-936** CSV/TSV 200 行后静默丢行，不像 XLSX 那样写 truncation note。
- **BUG-937** DOCX `mc:AlternateContent` 把所有 `mc:Choice` 拼接（重复文本）。

## 可观察断言

- 入口: `bsim ingest` / `bsim check` / `bsim trace` / `diagnoseRun` / `diagnoseExportZip` / `readSessionHeader` / `readSessionTailText` / `readTar`
- 看到: 10 条永久回归通过；攻击形状在预算内失败或线性完成；well-formed 文档文本仍无损
- 反例: 回退任一卡的修复 hunk → 该卡永久回归变红（`pnpm backlog:prove-red <card>` RED→GREEN）

## What Changes

- **PDF（928, 929, 930, 933）**：bfrange 索引合并/二分查重叠区间；CMap 块改线性扫描；单次查找/总解码文本有预算；trailer 扫描改区间索引。
- **session（931, 932）**：`readSessionHeader` 共享 zstd 聚合预算；tail 窗口在合法大帧跨窗口时仍能定位末帧（或正确判定 cwd）。
- **容器/文本（934, 935, 936, 937）**：tar case-fold 只拒绝 host 真会冲突的名字；export ZIP 只计日志 entry；CSV 截断显式记录；DOCX 只取第一个理解的 Choice。
- 明确不做：不改 `vendor/dsh`；不新增 spec 条款（全部 `x-conforms-to` 既有 requirement）；不做 drive-by 重构；不碰其他 cluster 的卡。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `ingest-ooxml.ts`, `ingest.ts`, `session-log.ts`, `case-tar.ts`, `trajectory-diagnose.ts`, `trace.ts`; tests: `tests/lib/run/round2-parser-budgets.e2e.ts` 及 parser spec
- Compatibility: 合法 PDF/DOCX/CSV/session log/tar 的输出保持；攻击输入从“慢/OOM/静默丢”变为“预算内失败或线性完成”
- Acceptance: 10 条永久回归（design.md Bug cluster 表）；`pnpm test:spec`、`pnpm test:e2e`、`pnpm verify:closeout` 全绿；10 张卡各自 `prove-red` RED→GREEN

## Decomposition

- source_issue: `BUG-928-pdf-overlap-bfrange-quadratic`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-929-pdf-cmap-block-regex-quadratic`, `BUG-930-pdf-long-bfrange-target-amplification`, `BUG-931-session-header-zstd-aggregate-budget`, `BUG-932-session-tail-compressed-window-empty`, `BUG-933-pdf-trailer-scan-quadratic`, `BUG-934-tar-dotless-i-overfold`, `BUG-935-export-zip-attachment-cap`, `BUG-936-csv-tsv-truncation-no-note`, `BUG-937-docx-multiple-choice-duplicated-text`
- why_this_many: 用户要求 change 数压到最少；10 张卡共享「untrusted parser bounded / linear / lossless」这一条规则，owner 是同一组文档与会话解码器。
- not_split_because: 10 个机制都归约到同一 parser-budget 不变量与同一组 round2 parser-budget 测试资产；拆成 10 个 change 会把成本乘 10，与用户要求相反。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ingest-pdf.ts`
- seam: gate
- bounded question: 10 个 untrusted parser 的边界输入是否都在预算内线性完成、well-formed 输入无损？
- adjacent contracts: `openspec/specs/run/lifecycle/spec.md`, `openspec/specs/run/evidence/spec.md`, `openspec/specs/platform/deployment/spec.md`, `openspec/specs/run/gates/spec.md`
- evidence seam: `tests/lib/run/round2-parser-budgets.e2e.ts`
- not in scope: `vendor/dsh`；新 spec 条款；Round 3 其他 cluster；drive-by refactor
- triggered policies: `openspec/rejected/run.md` R-019/R-024/R-031, `openspec/rejected/platform.md` R-001 (checked; no route revived)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ingest-pdf.ts`
- discovery entry: `tests/lib/run/round2-parser-budgets.e2e.ts`
- earliest capture layer: `tests/lib/run/round2-parser-budgets.e2e.ts`
