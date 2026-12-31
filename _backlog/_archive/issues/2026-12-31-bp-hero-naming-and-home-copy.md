---
status: 已结
opened: 2026-12-31
type: Feature
review: agent
reviewed: 2026-12-31
reviewer: subagent:5a1de2d9-0517-470c-bb0a-2cf18241aff5
review_note: Dual-axis APPROVED (subagent:5a1de2d9-0517-470c-bb0a-2cf18241aff5); verify:closeout PASS (32/32 verify + 178 spec + 77 e2e + 123 checks + 7 whole-client + test:page) + real Chrome E2E on 127.0.0.1:3132. AC1: dictionaries-{zh,en}-intake.ts (hero.headline=商业计划推演/Business Plan Simulation, BP-anchored hero.subtitle) + cockpit-client.spec.ts + dsh-whole-client-assembly.vitest.ts; AC2: brand.sidebar unchanged (商业推演 · BizSim / BizSim); AC3: intake.v7.*/placeholder.*/cue.draftReady + cockpit-intake-concierge.spec.ts + dsh-whole-client-intake-expert.vitest.ts; AC4: openspec/specs/cockpit/workspace-ui/spec.md + docs/glossary.md + packages/bizsim-pack/locale/{zh,en}.json
---

# Issue: 首页定名「商业计划推演」与 BP 主线文案对齐

## 问题与期望结果

- **来源研究**：[2026-12-31-bp-hero-naming-and-home-ux](../research/2026-12-31-bp-hero-naming-and-home-ux/README.md)（含 [bp-hero-naming-and-home-ux.md](../research/2026-12-31-bp-hero-naming-and-home-ux/bp-hero-naming-and-home-ux.md) 与视觉评审原型 `ux/index.html`）。
- **核心问题**：
  1. 首页主标题 `商业推演工作台` / `Business Simulation` 偏泛化（英文易联想商学院模拟游戏，中文带“工作台”虚词），且副标题遗漏了「商业计划书（BP / Business Plan）」这一核心对象。
  2. 3 张起步卡与 placeholder 需更紧扣 **BP（商业计划书）** 推演主线。
  3. 草稿态提示未明示「框内为未发送草稿，起步入口已暂隐」，当浏览器 `localStorage` 恢复历史草稿时容易让用户误以为系统预填了正文、3 卡首页丢失。
- **期望结果（经视觉评审与红蓝对抗拍板）**：
  1. Hero 主标题升级为 **`商业计划推演`** / **`Business Plan Simulation`**（配 `BizSim` 徽标，6 字去虚词、390px 稳单行），全站统一硬核动词族（推演/核对/实算/审查，不用「推敲」软化心智）。
  2. 左侧栏展开品牌保持 **`商业推演 · BizSim`** / **`BizSim`**（经 `SidebarRoot.tsx` 实测 `SIDEBAR_MIN=264px` 仅余 175px，避免截断并严守 `cockpit-copy.md` Rule 6）。
  3. Hero 副标题、3 张起步卡、默认/构思 placeholder 全部扣紧 **商业计划书（BP）** 主线；草稿态明确告知「当前框内有未发送草稿（起步入口已暂隐）— 可直接发送，或清空返回首页」+ `清空草稿`。

## 当前情况

- 交互式视觉原型已由用户评审通过并授权加速通过单个 OpenSpec change 落地。

## 未决问题

- 无。

## 下一步

- 通过 `pnpm openspec:new bp-hero-naming-and-home-copy --issue 2026-12-31-bp-hero-naming-and-home-copy --domain cockpit` 创建单个 `contract` change，更新字典/规格/词汇表/测试、复核并归档。

## 方案与取舍

- **已排查禁区（`openspec/rejected/cockpit.md`）**：`R-038`（原生 composer 不接管）、`R-039`（单入口）、`R-040`（`conversation.hero.brand.mark` 原生槽位）、`R-042`（全双语字典、零字面量、零 `#hex`）；`openspec/triggers.md` 无命中。
- **明确取舍**：弃用「推敲」作主称（避免矮化为 BP 文案润色工具）；侧栏不改为 `商业计划推演 · BizSim`（264px 窄栏硬截断），保持双层锚定。

## OpenSpec 落点

- capability: `cockpit/workspace-ui`
- 入口: DSH Web 空白 Lead 会话 Hero（`BizSimHeroMark`、`QuickstartDock`、`ComposerPlaceholder`）与侧栏品牌（`sidebar.brand.name`）
- 看到: Hero 展示 `商业计划推演` / `Business Plan Simulation` + `BizSim` 徽标与明确点题 BP 的副标题；3 张起步卡与 placeholder 扣紧 BP；草稿态明示「当前框内有未发送草稿（起步入口已暂隐）」+ `清空草稿`；侧栏保持 `商业推演 · BizSim` / `BizSim` 单行零截断
- 反例: Hero 仍显示 `商业推演工作台` / `Business Simulation`，副标题不含 BP / 商业计划书，或草稿态未说明未发送草稿与入口暂隐
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`pnpm closeout -- --apply`
- 明确不做: 不修改 `vendor/dsh/`；不改侧栏 `商业推演 · BizSim`；不改 `BizSim` 短徽标或 npm 包名；不使用「推敲」作产品主称

## Change map

- change_count: 1
- changes: bp-hero-naming-and-home-copy
- why_this_many: 单一 `cockpit/workspace-ui` 命名与 BP 首屏文案升级，边界清晰、一次 `contract` 交付
- not_split_because: Hero 标题、副标题、三卡、placeholder 与草稿提示同属一套首屏语义契约，拆分无意义
- landing_order: 1. bp-hero-naming-and-home-copy

## 验收标准

- **AC1（Hero 主标题与副标题 BP 定名）**：`hero.headline` 更新为 `商业计划推演` / `Business Plan Simulation`；`hero.subtitle` 明确点题 `商业计划书（BP）` / `business plan (BP)` 且保持单行路径预览（Rule 6）。
- **AC2（侧栏零截断保持）**：`brand.sidebar` 保持 `商业推演 · BizSim` / `BizSim` 单行不变。
- **AC3（BP 三卡 + 占位 + 草稿防误解提示）**：`intake.v7.*`、`intake.placeholder.*`、`intake.cue.draftReady` 全量中英同步更新，明确点题 BP 与“当前框内有未发送草稿（起步入口已暂隐）”，双语 1:1 键完整、零 CJK 泄漏。
- **AC4（规格、词汇表与包描述同步）**：`openspec/specs/cockpit/workspace-ui/spec.md`、`docs/glossary.md`、`packages/bizsim-pack/locale/{zh,en}.json` 与契约测试同步更新并全绿。

## 落地关联

- change: `bp-hero-naming-and-home-copy` (archived 2026-12-31)
