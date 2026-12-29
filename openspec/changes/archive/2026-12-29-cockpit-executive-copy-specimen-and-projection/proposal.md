# Proposal: cockpit-executive-copy-specimen-and-projection

## Why

Completes the second and final change of `2026-12-29-full-ui-ux-remediation-and-sweep`, resolving the remaining UI/UX findings from `_backlog/research/2026-12-29-full-ui-ux-surface-scan/`: future schema (`v15+`) mislabeled as `legacy` and throwing HTTP 400 on `detail=studio` (`UI-08`), `process.ts` `scopeOf` omitting v14 `owner: 'human'` plus raw `verdict.lens` and `iter-1` wording (`UI-11`), raw English blockers and CLI commands in executive cards (`UI-07`, `UI-12`), offline specimen and Studio formatting noise (`UI-09`, `UI-10`, `UX-03`), duplicate `Cases` preview topbar (`UX-01`), hidden Settings access on bound sessions (`UI-13`, `UX-04`), composer bottom clearance (`UX-04`), and narrow-header `CaseDocActions` clipping / missing clean reading link for `FINAL.md` (`UI-03`, `UX-02`).

## 可观察断言

- 入口: `GET /bizsim/projection`（含 `detail=process`/`detail=studio`）、`CockpitHub`、`Decision Desk`、`Cases` 预览、`CaseDocActions`、`ProcessTab`
- 看到: `v15-future` 返回 `schema_compat: 'future'`、`legacy: false` 与有界 `detail=studio` 200 并显示未来版本提示；`scopeOf` 正确计入 `human`、`process.tsx` 显示规范席位名与去 `iter-` 轮次；`CockpitHub` 顶栏提供次级设置入口图标；高管文案净化且存在 GUI 接受按钮时不再裸露 CLI 命令；离线示例隐藏空 `0→1` 差异卡、`暂无活跃问题卡` 并仅显示一次专家提示；敏感性/试算去重 `(B-02)`、`CNY/month / monthly` 并千分位格式化；`Cases` 预览去重标题头；`CaseDocActions` 收拢至紧凑菜单并提供 `?format=clean` 洁净版阅读入口
- 反例: 若 `v15-future` `detail=studio` 抛 400 或标为 `legacy: true`、若 `scopeOf` 漏计 `human`、若 `CockpitHub` 移除次级设置入口、若 `BlockerAlertList` 透出裸英文 `b.message`、或若 `SensitivityTornado` 保留重复 `(B-02)` 或 `/ monthly`，对应契约测试变红

## What Changes

- **Future schema 与 `detail=studio` 降级 (`UI-08`)**：`ProjectionData` 增加可选 `schema_compat?: 'supported' | 'retired' | 'future'`；`buildUnsupportedSchemaProjection` 对 `schema > RUN_SCHEMA_VERSION` 返回 `schema_compat: 'future'` 与 `legacy: false`；`buildStudioDetail` 对不支持的 schema 或未知方法返回有界空 `StudioDetail`（HTTP 200）；客户端渲染专属未来版本提示并保留 `FinalLink`。
- **`Process` 统计与呈现 (`UI-11`)**：`process.ts` `scopeOf` 将 `'human'` 与 `'user'` 一并计入人工决策；`process.tsx` 汇总 `user + human`、使用 `canonicalSeatLabel`、前端剥离 `iter-` 前缀，并规整 `技术明细` 行对齐。
- **`CockpitHub` 设置入口与 `composerSeat` 留白 (`UI-13`, `UX-04`)**：保持 2 个主分段 tab（`brief | process`）及 `SettingsEntry` 隐藏契约不变，在 `CockpitHub` 顶栏 `actions` 增加次级设置图标按钮；增大 `.bsim-view--wide` 底部留白避开宿主 `composerSeat`。
- **高管语言净化与兼容卡片收敛 (`UI-07`, `UI-12`)**：`BlockerAlertList` 按 `kind`/`code` 映射双语高管提示（保留原文于 `title`，并跳过与 `CompatBreakerBanners` 重复的 `pack_compat` 行）；当存在 GUI 接受按钮时隐藏主卡片中的 `bsim accept-pack` 终端命令；净化 `PEV-C`/`4 阶梯`/`FEEDBACK.md` 等术语。
- **Specimen / Studio / Sensitivity 打磨 (`UI-09`, `UI-10`, `UX-03`)**：`IterationDiffCard` 本地化指标名与席位名并在离线示例隐藏 `0→1` 空卡；`PanelSpectrumMatrix` 将 `studio.panelSpecimenNote` 移出循环仅渲染一次；离线示例隐藏 `暂无活跃问题卡` 并显示 `预置只读示例`；`SensitivityTornado` 去重 `(B-02)`/`（B-02）`、去重 `CNY/month / monthly`、格式化千分位并补指标名，`WhatIfLab` 格式化千分位。
- **`Cases` 预览去重、`CaseDocActions` 窄屏与洁净版 `FINAL` (`UI-03`, `UX-01`, `UX-02`)**：`mode === 'preview'` 省略重复的 `决策台 · <question>` 标题行；`CaseDocActions` 紧凑阈值提升至 `< 460` 并新增 `?format=clean` 洁净版阅读按钮；`DossierDeliverySection` 并列提供洁净版链接且保持 `FinalLink` `openDocument` / `href` 契约不动。
- 明确不做：不修改 `vendor/dsh/`，不接管 `composerSeat`（`R-038`），不修改 `specimens/cafe-payback/` 基线文件。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: `scopeOf` 计入 v14 `human` 决策；未来 schema 区分 `schema_compat: 'future'` / `legacy: false`，`buildStudioDetail` 对不支持的 schema 或方法有界降级返回 HTTP 200
- `cockpit/decision-ui`: `CockpitHub` 顶栏次级设置图标；高管语言净化与兼容命令收敛；离线示例与 Studio/Sensitivity 格式化打磨；`Cases` 预览去重、`composerSeat` 留白与洁净版 `FINAL` 阅读入口

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/{projection.ts,studio.ts,process.ts}`, `packages/bizsim-pack/src/client/contract/{cockpit-hub.tsx,view-model.ts,helpers.tsx,studio.css,surface.css,dictionaries-zh.ts,dictionaries-en.ts}`, `packages/bizsim-pack/src/client/cases/cases.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/decision/{dossier-sections.tsx,iteration-diff-card.tsx,charts.tsx,studio-labs.tsx}`, `packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx`, `tests/lib/run/schema-corpus.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/contracts/{cockpit-charts-whatif.spec.ts,cockpit-client-surfaces.spec.ts,cockpit-client-interactions.spec.ts}`
- Compatibility: 纯向后兼容；`FinalLink` 与 `SettingsEntry` 既有契约不变；`data.pev.iteration` 后端保持 `'iter-1'`
- Acceptance: `2026-12-29-full-ui-ux-remediation-and-sweep` AC6, AC7, AC8, AC9, AC10

## Decomposition

- source_issue: `2026-12-29-full-ui-ux-remediation-and-sweep`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: `checks/gates/openspec.ts` 硬限单 Change `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4`；问题跨越 4 个 capability，2 个 Change 为最小合法数量。
- not_split_because: 未来 schema 与 `process` 统计的投影字段直接被 `decision-ui` 的高管视图消费，合并在 Change 2 闭环验证最紧凑。
- landing_order: 1. `cockpit-ui-ux-layout-states-and-toolviews`（已归档 `5a9e30af9`） → 2. `cockpit-executive-copy-specimen-and-projection`

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` + `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: 如何以最小契约改动完成未来 schema/process 统计诚实性、高管文案净化、离线示例打磨、设置入口可达与洁净版 `FINAL` 直达？
- adjacent contracts: `cockpit/workspace-ui`（不破坏 `SettingsEntry`、`FinalLink` 与 `cafe-payback` 14 门禁）
- evidence seam: `tests/lib/` + `tests/contracts/` + `pnpm test:page` + `pnpm probe:ui-sweep`
- not in scope: `vendor/dsh/`、`HOST-01..03`、`specimens/cafe-payback/` 基线改写
- triggered policies: `R-037`, `R-038`, `R-042`, `R-046`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/` + `packages/bizsim-pack/src/client/`
- discovery entry: `BizSim Web UI` / `GET /bizsim/projection`
- earliest capture layer: `tests/lib/` + `tests/contracts/`
