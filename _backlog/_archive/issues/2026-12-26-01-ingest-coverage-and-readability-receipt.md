---
status: 已结
opened: 2026-12-26
type: Feature
review: agent
reviewed: 2026-12-26
reviewer: subagent:6fcdd417-75f3-490a-b4f2-9ee848f4ec78
review_note: AC1: b9e09a30 (ingest-coverage-contract, reviewer f390042b APPROVED) packages/bizsim-pack/src/lib/ingest.ts + ingest-ooxml.ts + ingest-pdf.ts + tests/lib/run/ingest.spec.ts; AC2: packages/bizsim-pack/src/lib/gates/sources.ts + tests/lib/gates/sources.spec.ts; AC3: 876dbb03 (ingest-receipt-cockpit) + 121f27a5 (ingest-h0-skill-disclosure) QuickstartDock/projection/studio/start SKILL.md (Decision Desk SRC-* badge UI deferred to Issue 06 1/3 cockpit/decision-ui per AC3); AC4: packages/bizsim-pack/src/shared/ingest-contract.ts (zero node:*), runtime/reports/verify/2026-12-26T08-00-35-141Z.json (32/32 PASS), runtime/reports/verify/2026-12-26T08-03-34-034Z.json (32/32 PASS), test-spec-u2 (187/187), test-client-u2 (6/6, 50/50), test-e2e-u2 (69/69), test-checks-u2 (119/119), probe:eval --self-check (26 slices PASS), subagent:6fcdd417-75f3-490a-b4f2-9ee848f4ec78 APPROVED.
---

# Issue: 材料入库可读性契约、原生图表提取与三触点读取回执（#10）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

当前材料入库链路只抽取文档纯文本，且缺少统一的可读性信号回执：
- 含可选文字的混合型 PDF（文字页 + 财务截图表/竞品截图页）只要整份文档非空字符 `> 0` 就被标为 `status: 'ok'`，静默漏掉图片页；
- PPTX / DOCX 内嵌原生 XML 图表与位图、PPTX 隐藏页被静默丢弃，零计数、零告警；
- `.xls` / `.xlsb` 仅写一句占位说明却标为 `status: 'converted'` 计入 `summary.converted`；
- XLSX 缺少 `<v>` 缓存值的公式直接吐出 `=FORMULA` 字面量且无计数告警；
- 截断文案写着 `preserved in raw/`，但建案冻结并未将 `raw/` 拷入案件目录，多文件 `BP.md` 超过 400,000 字符截断后后续文件可能被静默挤出主摘要；
- 入库警告断在 `manifest.json`，未透传到 `gates/sources.ts`、首屏导入回执条、H0 开场交底与决策台 `SRC-*` 证据区。

期望结果：建立单一共享入库可读性契约，能确定性抽取的原生 XML 图表绝不丢，抽不了的盲区绝不瞒，采用透明标黄不阻断流控，并在首屏、H0 与决策台三触点呈现一致的「材料读取回执」。

## 当前情况

- 入库主流程位于 [ingest.ts](../../packages/bizsim-pack/src/lib/ingest.ts)（`MAX_DELIMITED_ROWS = 200`、`maxAssembledChars = 400_000`、`.xls`/`.xlsb` 走 `rawOnly: true` 误算入 `converted`）。
- OOXML 与 PDF 提取器位于 [ingest-ooxml.ts](../../packages/bizsim-pack/src/lib/ingest-ooxml.ts) 与 [ingest-pdf.ts](../../packages/bizsim-pack/src/lib/ingest-pdf.ts)。
- 建案复制逻辑位于 [init.ts](../../packages/bizsim-pack/src/lib/init.ts)（仅拷贝 `manifest.json` 与 `extracted/`）。
- 来源门禁位于 [sources.ts](../../packages/bizsim-pack/src/lib/gates/sources.ts)。
- 驾驶舱首屏导入回执位于 [quickstart.tsx](../../packages/bizsim-pack/src/client/intake/quickstart.tsx)，H0 入口指引位于 [start/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)。
- 对应调研结论 `#10` 已定稿并通过定性前对抗自审，本卡当前停在 `推敲中` 供用户 Review。

## 未决问题

- 已拍板（Owner 决断）：流控策略采取「**不阻断入库与建案，全程透明标黄 + H0 强制交底 + `BASIS.md ## Coverage` 留痕**」；维持 `200 行 / 400k 字符` 护栏上限（修正误导性 `preserved in raw/` 文案并明示 `bpTruncated` / `omittedFromBp[]`）。

## 下一步

用户审阅确认本卡与其余关联 Issue 的范围与优先级后，执行 `pnpm backlog:move 2026-12-26-01-ingest-coverage-and-readability-receipt --status 待落地`，再按 `landing_order` 顺序开启首片 OpenSpec 变更 `ingest-coverage-contract`。

## 方案与取舍

- **零依赖确定性提取与探测**：
  - 零依赖解析 PPTX/DOCX 原生 XML 图表（`ppt/charts/chart*.xml`、`word/charts/chart*.xml`）分类轴与缓存数值，输出标准 Markdown 表格到对应 Slide / 段落位置；
  - `extractPdfText` 改为按 `/Root -> /Pages -> /Kids` 树遍历获取真实 1-based 页码（树损坏时回退对象序并标 `pageOrderApprox: true`），判图片页前先展开 `/Resources /XObject` 中的 `/Subtype /Form` 表单流（防止 Keynote/Figma 导出 PDF 误报纯图页），输出精确 `imageOnlyPages[]`；
  - `.xls` / `.xlsb` 从 `converted` 摘帽为独立 `raw_only` 状态，重构 `processDirectory` 确保仍复制进 `raw/`、在 `BP.md` 列作不可解析占位，并在 `IngestSummary` 独立计数 `rawOnly`（不计入 `converted` 也不丢入 `skipped`）；
  - XLSX 补 `uncachedFormulaCount` 与 `hiddenSheetCount`；PPTX 补 `imageCount`、`imageSlides[]`、`hiddenSlideCount`；
  - 维持 `200 行 / 400k 字符` 上限，修正误导性 `preserved in raw/` 文案，在 `manifest.json` 顶层记录 `bpTruncated` 与 `omittedFromBp[]`。
- **流控与门禁留痕**：入库与 `bsim init` 保持不阻断，但 `gates/sources.ts` 在存在 `input/materials/manifest.json` 时强校验——每个带盲区/截断/未缓存公式/`raw_only`/`scanned_pdf` 标记的文件，必须在 `BASIS.md ## Coverage` 中有对应行（`item` 含该文件 `relPath` 或准确 basename 且 `state ∈ { partial, missing }`）。
- **三触点「材料读取回执」**：① `quickstart.tsx` 导入回执条展示“已完整读取 X 份 · 含图片页/截断/未解析 Y 份”及可展开明细；② `start/SKILL.md` 要求单文件与文件夹一视同仁在 H0 开场交底读取盲区或正面背书；③ 决策台证据区由 `projection.ts` 只读加载 `manifest.json`，在 `SRC-*` 上展示“完整文本读取 / 部分读取”诚实徽标。
- **单一共享契约**：在 `packages/bizsim-pack/src/shared/` 下新增零 `node:*` 的 `ingest-contract.ts` 沉淀 `IngestFileSignals` / `IngestNoticeCode` / `IngestSummary`，各格式提取器统一为 `(buf, ctx) => { markdown, signals }` 签名；在 `tests/lib/` 固化合成金样本回归集。
- **取舍**：放弃重型 OCR 原生依赖（守住零运行依赖可移植性），放弃直接硬阻断建案（避免把真实残缺 BP 卡死在入口外）；单文件原生附件不改宿主，回执落在 H0 与决策台。
- **禁区与触发器核对**：已对照 `openspec/rejected/` 与 `openspec/triggers.md`——守住 [R-001](../../openspec/rejected/platform.md#r-001)（不改 `vendor/dsh/`）、[R-003](../../openspec/rejected/platform.md#r-003)（零新增第三方运行时依赖）、[R-015](../../openspec/rejected/agent.md#r-015)（不改 `preset.patch.yml`）、[R-037](../../openspec/rejected/cockpit.md#r-037)（客户端只读投影）、[R-042](../../openspec/rejected/cockpit.md#r-042)（双语词典与宿主主题变量）、[R-049](../../openspec/rejected/repo.md#r-049)（单变更 `<= 2` capability）；排查 [triggers.md](../../openspec/triggers.md) 未命中额外挂起触发器。

## OpenSpec 落点

- capability: `openspec/specs/run/lifecycle/spec.md`, `openspec/specs/artifacts/basis/spec.md`, `openspec/specs/cockpit/projection/spec.md`, `openspec/specs/cockpit/workspace-ui/spec.md`, `openspec/specs/agent/orchestration/spec.md`
- 入口: `bsim ingest`、`POST /bizsim/intake/import`、`bsim check --gate sources`、Lead `start` skill、驾驶舱首屏导入回执条与决策台证据区 `SRC-*`
- 看到: PPTX/DOCX 原生图表落盘为标准 Markdown 表格；混合 PDF 精确报出 `imageOnlyPages`；`.xls`/`.xlsb` 独立计入 `rawOnly`；首屏导入回执条、H0 开场与决策台 `SRC-*` 三处一致展示「完整文本读取 / 部分读取」回执
- 反例: 含截图财务页的混合 PDF 静默标 `ok` 无告警；`.xls` 计入 `converted`；带盲区文件未在 `BASIS.md ## Coverage` 标 `partial`/`missing` 却通过 `sources` 门禁
- 证据面: `tests/lib/run/ingest.spec.ts`、`tests/lib/run/round8-ingest-truth.spec.ts`、`tests/lib/gates/sources.spec.ts`、`tests/lib/cockpit/intake-import.spec.ts`、`tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`、不引入 OCR 第三方依赖、不硬阻断含盲区材料入库建案、不改 `preset.patch.yml`（决策台 `SRC-*` 读取徽标归位至卡 `06` 1/3 `cockpit/decision-ui` 与 `deriveTrustProof` 同批落地）

## 验收标准

- **AC1**：PPTX/DOCX 原生 XML 图表确定性输出为 Markdown 表格；PDF 按 `/Root -> /Pages -> /Kids` 真页序并展开 `/Subtype /Form` 输出精确 `imageOnlyPages[]`（树损坏时标 `pageOrderApprox: true`）；`.xls`/`.xlsb` 拆为独立 `raw_only` 且复制进 `raw/`、独立计入 `summary.rawOnly`；XLSX 输出 `uncachedFormulaCount` 与 `hiddenSheetCount`；PPTX 输出 `imageCount`、`imageSlides[]` 与 `hiddenSlideCount`；多文件组装截断时 `manifest.json` 显式写入 `bpTruncated` 与 `omittedFromBp[]` 并修正误导性 `preserved in raw/` 文案。
- **AC2**：存在 `input/materials/manifest.json` 时，`bsim check --gate sources` 校验每个带盲区/截断/未缓存公式/`raw_only`/`scanned_pdf` 的文件必须在 `BASIS.md ## Coverage` 有对应 `relPath` 或 basename 行且 `state ∈ { partial, missing }`，缺漏即变红。
- **AC3**：驾驶舱首屏导入回执条支持摘要与展开明细（不渲染失效的 `input/materials/raw/` 链接）；`start/SKILL.md` 要求单文件与文件夹一视同仁在 H0 开场交底读取盲区或正面背书；`projection.ts`/`studio.ts` 只读透出 `materials` 与 `StudioSourceItem.readability`/`notices`（决策台 `SRC-*` 徽标 UI 与卡 `06` 1/3 `cockpit/decision-ui` 协同落地）。
- **AC4**：在 `packages/bizsim-pack/src/shared/` 沉淀零 `node:*` 的单一入库可读性契约与统一提取器签名，在 `tests/lib/` 固化合成金样本回归集，`pnpm verify` 与 `pnpm test:client:whole` 全绿。

## Change map

- change_count: 3
- changes: ingest-coverage-contract, ingest-receipt-cockpit, ingest-h0-skill-disclosure
- why_this_many: 按 `R-049`（单变更 `<= 2` capability）拆为 3 片 `standard` 变更：① 后端提取与来源门禁（`run/lifecycle`, `artifacts/basis`）；② 驾驶舱首屏读取回执（`cockpit/projection`, `cockpit/workspace-ui`；决策台 `SRC-*` 徽标与卡 `06` 1/3 `cockpit/decision-ui` 协同）；③ `start/SKILL.md` H0 交底（`agent/orchestration`）。
- not_split_because: 同属 `#10` 单一入库可读性契约垂直闭环，后端提取与门禁共用同一份 `IngestFileSignals` 契约，前端回执与 H0 交底同卡收口确保一次做透。
- landing_order: ingest-coverage-contract → ingest-receipt-cockpit → ingest-h0-skill-disclosure

## 落地关联

- change: `ingest-coverage-contract` (archived 2026-12-26)
- change: `ingest-receipt-cockpit` (archived 2026-12-26)
- change: `ingest-h0-skill-disclosure` (archived 2026-12-26)
