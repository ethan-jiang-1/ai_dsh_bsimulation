# Proposal: bp-hero-naming-and-home-copy

## Why

在 2026-12-31 视觉化评审与红蓝对抗（[bp-hero-naming-and-home-ux.md](../../../_backlog/research/2026-12-31-bp-hero-naming-and-home-ux/bp-hero-naming-and-home-ux.md)）中确认：首屏主标题 `商业推演工作台` / `Business Simulation` 偏泛化且副标题缺少「商业计划书（BP）」锚点；同时草稿态提示未明示「当前框内有未发送草稿（起步入口已暂隐）」，易让用户将浏览器恢复的旧草稿误认为默认文案并误以为 3 卡首屏消失。

## 可观察断言

- 入口: DSH Web 空白 Lead 会话 Hero（`BizSimHeroMark`、`QuickstartDock`、`ComposerPlaceholder`）与侧栏品牌（`sidebar.brand.name`）
- 看到: Hero 展示 `商业计划推演` / `Business Plan Simulation` + `BizSim` 徽标与明确点题 BP 的副标题；3 张起步卡与 placeholder 扣紧 BP 主线；草稿态明示「当前框内有未发送草稿（起步入口已暂隐）— 可直接发送，或清空返回首页」+ `清空草稿`；侧栏保持 `商业推演 · BizSim` / `BizSim` 单行零截断
- 反例: 若回退 `hero.headline` 为 `商业推演工作台` / `Business Simulation`、副标题缺少 BP 定位或草稿态省略未发送草稿提示，对应契约与 whole-client 测试立即变红

## What Changes

- 将 Hero 主标题升级为 `商业计划推演` / `Business Plan Simulation`（去「工作台」虚词，与 `BizSim` 徽标 390px 稳单行），保持侧栏 `商业推演 · BizSim` / `BizSim` 单行零截断（`SIDEBAR_MIN=264px` 像素实测）。
- 更新 Hero 副标题、3 张起步卡、默认/构思 `placeholder` 全面扣紧 **商业计划书（BP）** 推演主线（全站统一硬核动词族，不用「推敲」软化心智）。
- 将草稿态提示升级为明确告知「当前框内有未发送草稿（起步入口已暂隐）— 可直接发送，或清空返回首页」+ `清空草稿`（中英双语同步）。
- 同步更新 `openspec/specs/cockpit/workspace-ui/spec.md`、`docs/glossary.md`、`packages/bizsim-pack/locale/{zh,en}.json` 与契约测试。
- 明确不做：不修改 `vendor/dsh/`；不更改侧栏 `商业推演 · BizSim` / `BizSim`；不改 `BizSim` 徽标或 npm 包名；不更改 `QuickstartDock` 布局结构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: 更新 Hero 双语主标题为 `商业计划推演` / `Business Plan Simulation`（保持侧栏 `商业推演 · BizSim` / `BizSim`），并强化空白首屏 BP 主线与草稿态防误解提示契约。

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/locale/zh.json`, `packages/bizsim-pack/locale/en.json`, `docs/glossary.md`
- Compatibility: 纯双语文案与规格对齐，无状态/schema/布局破坏性变更。
- Acceptance: `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`

## Decomposition

- source_issue: `2026-12-31-bp-hero-naming-and-home-copy`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 单一 `cockpit/workspace-ui` 命名与 BP 首屏文案升级，一次 `contract` 交付
- not_split_because: 标题、副标题、三卡、placeholder 与草稿提示共享同一首屏语义契约
- landing_order: 1. bp-hero-naming-and-home-copy

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/dictionaries-{zh,en}-intake.ts`
- seam: ui
- bounded question: 如何以最小精准改动将首屏主标题、副标题、三卡、占位与草稿提示统一对齐到「商业计划推演（BP）」并守住 264px 侧栏单行零截断
- adjacent contracts: `cockpit/workspace-ui`, `docs/glossary.md`, `docs/architecture/cockpit-copy.md`
- evidence seam: client contract specs + whole-client assembly/intake/decision + `dom-replay` (`test:page`)
- not in scope: `vendor/dsh/`、侧栏改名、布局重构、`BizSim` 短品牌更名
- triggered policies: `exploratory-bp-simulation.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/contract/dictionaries-{zh,en}-intake.ts`
- discovery entry: DSH Web blank Lead Hero & sidebar brand
- earliest capture layer: `.spec.ts` + `test:client:whole` + `test:page`
