# Proposal: ingest-receipt-cockpit

## Why

Change `ingest-coverage-contract` (1/3 of Issue `01`) persisted structured extraction readability signals (`signals`, `notices`, `rawOnly`, `bpTruncated`, `omittedFromBp`) into `input/materials/manifest.json`, and enforced disclosure in `bsim check --gate sources`. However, operators still cannot see readability gaps or clean-read confirmations in `RunProjection`, `StudioDetail.sources[]`, or the blank Lead Quickstart folder-import cue.

## 可观察断言

- 入口: `GET /bizsim/projection`、`GET /bizsim/projection?detail=studio` 与空白 Lead 会话 `QuickstartDock` 文件夹导入回执条
- 看到: 干净文件夹显示正向「完整读取」回执条；含图片页 / 未缓存公式 / `raw_only` / 截断 / 跳过或 `bpTruncated` 时显示标黄回执条与可展开明细（无失效 `input/materials/raw/` 链接），`projection.materials` 与 `StudioSourceItem.readability`/`notices` 如实透出
- 反例: 若 `manifest.json` 损坏或为软链却静默返回正常空态、或把含盲区/截断目录显示成全绿无告警、或输出 `input/materials/raw/` 死链，对应单测与契约测试必须变红

## What Changes

- 在零 `node:*` 共享契约 `packages/bizsim-pack/src/shared/ingest-contract.ts` 新增 `classifyIngestFileReadability`、`buildMaterialsReadability` 与 `ProjectionMaterialsReadability` / `ProjectionMaterialFileReceipt` 类型（不含 `rawRel`）。
- 在 `cockpit/projection-enrichment.ts` 与 `cockpit/projection.ts` 新增只读 `collectMaterialsReadability`（复用 `readJsonObject(..., { rejectSymlinks: true })` 与 `validateIngestManifestShape`），输出 `materials: ProjectionMaterialsReadability | null`。
- 在 `cockpit/studio.ts` 按 `coverageItemMatchesFile` 或归一化 `extractedRel` 为 `StudioSourceItem` 附加 `readability` 与 `notices`（供卡 `06` 1/3 `cockpit/decision-ui` 渲染 `SRC-*` 徽标）。
- 升级 `intake-actions.tsx` 与 `quickstart.tsx` 的导入回执条，按 `zh`/`en` 双语展示 `rawOnly` / `partial` / `bpTruncated` / `allClear` 与可展开 `<details>` 明细（`surface.css` 仅用 `--dsw-*` token）。
- 明确不做：不改 `start/SKILL.md`（留给 3/3 `ingest-h0-skill-disclosure`）、不在本片渲染决策台 `SRC-*` 徽标 UI（协同卡 `06` 1/3 `cockpit/decision-ui`）、不改 `vendor/dsh/` 或 `preset.patch.yml`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: 扩展只读 `RunProjection.materials` 与 `StudioSourceItem.readability`/`notices` 透出（复用 `validateIngestManifestShape` 与防软链 fail-closed），不暴露 `rawRel`。
- `cockpit/workspace-ui`: 升级空白 Lead `QuickstartDock` 文件夹导入回执条为区分「完整读取」与「标黄+可展开盲区明细」的双语诚实回执（零 `raw/` 死链）。

## Impact

- Owner files: `packages/bizsim-pack/src/shared/ingest-contract.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`
- Compatibility: `RunProjection.materials` 为新增可选字段（无 `manifest.json` 时为 `null`）；`StudioSourceItem.readability`/`notices` 为可选字段；旧 mock 仅带 `summary.converted` 时仍显示正向 ready 态。
- Acceptance: `tests/lib/cockpit/projection-v9.spec.ts`、`tests/contracts/cockpit-intake-concierge.spec.ts`（或既有 intake 契约测试）、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`pnpm build:pack`、`pnpm verify --strict-warnings`、`pnpm test:spec`、`pnpm test:client:whole`。

## Decomposition

- source_issue: `2026-12-26-01-ingest-coverage-and-readability-receipt`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: 按 `R-049`（单变更 `<= 2` capability）将 `#10` 拆为 backend 提取/门禁、驾驶舱只读回执、H0 skill 交底三片独立闭环。
- not_split_because: 同一份 `ProjectionMaterialsReadability` 共享契约同时驱动宿主只读投影与首屏导入回执条，合并交付可避免未消费字段与重复转换。
- landing_order: ingest-coverage-contract → ingest-receipt-cockpit → ingest-h0-skill-disclosure

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` & `packages/bizsim-pack/src/client/intake/quickstart.tsx`
- seam: ui
- bounded question: 如何以零 `node:*` 共享契约将 `manifest.json` 可读性信号只读透出到投影、Studio 来源与 Quickstart 文件夹回执条，且绝不暴露失效 `raw/` 链接？
- adjacent contracts: `shared/ingest-contract.ts`（1/3 已归档）、`cockpit/decision-ui`（卡 `06` 1/3 消费 `StudioSourceItem.readability`/`notices`）
- evidence seam: `buildProjection`、`buildStudioDetail`、real in-process `QuickstartDock` DOM rendering
- not in scope: `start/SKILL.md` H0 交底、决策台 `SRC-*` 徽标 UI、`vendor/dsh/`、`preset.patch.yml`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/ingest-contract.ts`
- discovery entry: `GET /bizsim/projection` & `QuickstartDock`
- earliest capture layer: `tests/lib/cockpit/projection-v9.spec.ts` + `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`
