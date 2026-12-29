# Proposal: cockpit-ui-ux-layout-states-and-toolviews

## Why

2026-12-29 full 5-layer UI/UX audit (`_backlog/research/2026-12-29-full-ui-ux-surface-scan/`) uncovered P0 layout clipping/crushing bugs (`UI-01`, `UI-02`, `UI-14`, `UI-15`), 3 missing deep-tool views (`UI-04`), misleading terminal/blocked fault precedence (`UI-06`), missing `superseded` badge & duplicate-title disambiguation in `Cases` (`UI-05`), WCAG AA contrast regressions in light/dark themes (`UI-16`, `UX-07`), a 5-pill badge storm in live `BriefPulse` (`UX-01`), and the lack of a reusable Playwright visual sweep probe (`Wave 0`).

## 可观察断言

- 入口: BizSim Web 驾驶舱（首屏、案件列表、对话进度坞、交付卡片、实时 BriefPulse、类型化工具卡片）及 `pnpm probe:ui-sweep`
- 看到: 角标与图标不再裁切挤压，6 个宿主工具均有类型化卡片，终态不报假漂移且 `blocked` 优先，重名案件带 slug 消歧且 `superseded` 有独立徽标，亮暗双主题对比度达标，live `BriefPulse` 徽标收敛至 `<= 3` 个，`pnpm probe:ui-sweep` 输出六合一审计报告与 `gallery.html`
- 反例: 若 `.bsim-header-id .bsim-tag` 去掉 `flex-shrink: 0`、若 `situation.ts` 恢复将 `compatible_drift` 置于 `blocked` 之前或未屏蔽终态、或若 `BIZSIM_TYPED_TOOL_NAMES` 漏掉任一 `BIZSIM_DEEP_TOOL_NAMES` 成员，对应契约测试变红

## What Changes

- 新增常驻 Playwright 视觉走查探针 `probes/e2e/ui-sweep.ts`（`pnpm probe:ui-sweep`），复用 `vendor/dsh/apps/web/package.json` 中的 `playwright` 与系统 Chrome，支持 `--live` / `--matrix` / `--compare`、`gallery.html`、六合一 DOM/console/contrast/overflow/clipped-text/HTTP oracle 与 `ariaSnapshot()`；在核心页面补充稳定 `data-bsim-*` 锚点。
- 修复 P0 布局截断与移动端/标点细节：`SurfaceHeader` `.bsim-tag` 防挤压（`UI-02`）、`CaseProgressDock` 标题与角标换行防裁切（`UI-01`）、`DeliverableTurnCard` `<BizSimMark>` 防挤压（`UI-14`）、390px `Cases` 详情头内边距与首屏副标题断行及 Quickstart 三卡标点一致（`UI-15`）。
- 扩展类型化工具卡片注册表覆盖全部 6 个宿主工具：`bizsim_calc`、`bizsim_state`、`bizsim_check`、`bizsim_case`、`bizsim_project`、`bizsim_transition`，并新增覆盖率契约测试锁住与 `BIZSIM_DEEP_TOOL_NAMES` 的一致性（`UI-04`）。
- 修复 `situation.ts` 状态诚实性：终态（`closed`/`published`/`superseded`）屏蔽 `compatible_drift` 故障，且存活阻塞态 `blocked` 优先于 `compatible_drift`（`UI-06`）。
- 增强 `Cases` 辨识度：`superseded` 行渲染独立中性徽标且不显示待处理动作标签；仅当多个案件标题重复时渲染 `.bsim-case-slug` 消歧（`UI-05`）。
- 使用纯 `--dsw-*` 与 `color-mix()` 升级亮暗双主题 WCAG AA 对比度（零硬编码十六进制色，`UI-16`、`UX-07`），并将 live `BriefPulse` 检查段徽标收敛至 `<= 3` 个（`UX-01`）。
- 明确不做：不修改 `vendor/dsh/`，不处理 `HOST-01..03`；高管文案净化、`v15-future` / `process` 统计、Specimen/Studio 格式化、`Cases` 预览去重、`CockpitHub` 设置入口与洁净版 `FINAL` 留给 Change 2（`cockpit-executive-copy-specimen-and-projection`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: 非挤压 `SurfaceHeader` 角标、390px 详情头边距与首屏副标题断行、token 原生 WCAG AA 对比度与 `data-bsim-*` 锚点、`Cases` `superseded` 徽标与重名 slug 消歧、`situation.ts` 终态屏蔽与 `blocked` 优先
- `cockpit/live-ui`: 类型化工具卡片覆盖全部 6 个宿主工具（含 `bizsim_case`/`bizsim_project`/`bizsim_transition`），`CaseProgressDock` 与 `DeliverableTurnCard` 防裁切防挤压，live `BriefPulse` 徽标收敛至 `<= 3` 个

## Impact

- Owner files: `probes/e2e/ui-sweep.ts`, `probes/e2e/README.md`, `package.json`, `packages/bizsim-pack/src/client/contract/{surface.css,studio.css,situation.ts,dictionaries-zh.ts,dictionaries-en.ts,dictionaries-zh-intake.ts,dictionaries-en-intake.ts}`, `packages/bizsim-pack/src/client/cases/{case-card.tsx,cases.tsx}`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `tests/contracts/{situation-engine.spec.ts,cockpit-expert-onboarding.spec.ts}`
- Compatibility: 纯向后兼容；不改变磁盘案件格式与 HTTP API 契约；探针严格留在 `probes/e2e/`（`R-046`）
- Acceptance: `2026-12-29-full-ui-ux-remediation-and-sweep` AC1, AC2, AC3, AC4, AC5

## Decomposition

- source_issue: `2026-12-29-full-ui-ux-remediation-and-sweep`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: `checks/gates/openspec.ts` 硬限单 Change `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4`；问题横跨 `workspace-ui`、`live-ui`、`decision-ui`、`projection` 四个 capability，2 个 Change 为最小合法数量。
- not_split_because: 探针工具、`workspace-ui`（布局/对比度/Cases/situation）与 `live-ui`（进度坞/工具卡片/BriefPulse）共用同一批 CSS token 与 `data-bsim-*` 锚点，合并为一轮验证闭环成本最低。
- landing_order: 1. `cockpit-ui-ux-layout-states-and-toolviews` → 2. `cockpit-executive-copy-specimen-and-projection`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/` + `probes/e2e/ui-sweep.ts`
- seam: ui
- bounded question: 如何以零新增依赖建立可复用 Playwright 走查探针，并闭环 `workspace-ui`/`live-ui` 的布局裁切、工具卡片覆盖、状态诚实性与亮暗对比度缺陷？
- adjacent contracts: `cockpit/decision-ui`（保留 `SettingsEntry` 与 `FinalLink` 契约不动）
- evidence seam: `tests/contracts/*.spec.ts` + `pnpm test:client:whole` + `pnpm test:page` + `pnpm probe:ui-sweep`
- not in scope: `vendor/dsh/`、`HOST-01..03`、Change 2 所属的 `projection` / `decision-ui` 改造
- triggered policies: `R-037`, `R-038`, `R-042`, `R-046`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/` + `probes/e2e/ui-sweep.ts`
- discovery entry: `pnpm probe:ui-sweep` / `BizSim Web UI`
- earliest capture layer: `tests/contracts/` + `pnpm test:page`
