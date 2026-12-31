---
status: 已结
opened: 2026-12-31
type: Feature
review: agent
reviewed: 2026-12-31
reviewer: subagent:40dba125-c83b-4899-903e-06a89465422c
review_note: Dual-axis APPROVED (Axis1 subagent:40dba125-c83b-4899-903e-06a89465422c, Axis2 subagent:106ea92b-8d8f-4b26-aada-9f328624dd6d); verify:closeout PASS (32/32 verify + spec + e2e + checks + whole-client + test:page). AC1: docs/architecture/cockpit-copy.md:51-55 + dictionaries-{zh,en}-intake.ts + tests/contracts/cockpit-intake-concierge.spec.ts::UX v11-Final; AC2: packages/bizsim-pack/src/client/intake/quickstart.tsx + surface.css + tests/contracts/cockpit-intake-concierge.spec.ts::UX v11-Final; AC3: quickstart.tsx::focusComposerEditor + tests/contracts/cockpit-intake-concierge.spec.ts::UX v11-Final; AC4: quickstart.tsx::renderCueBanner + tests/contracts/cockpit-intake-concierge.spec.ts::UX v11-Final + dsh-whole-client-decision.vitest.ts; AC5: quickstart.tsx::HeroOptionsEntry + tests/contracts/cockpit-intake-concierge.spec.ts::UX v11-Final; AC6: packages/bizsim-pack/src/host/default-workspace.ts:455-489 + tests/lib/host/host-default-workspace.spec.ts::BSIM_WORKSPACE targeting default-bsim-workspace
---

# Issue: 极简尊严首屏入口、草稿脱困与开发态工作区友好标题

## 问题与期望结果

- **来源研究**：[2026-12-31-entry-first-screen-delight](../research/2026-12-31-entry-first-screen-delight/README.md)（含 [红蓝对抗终审报告](../research/2026-12-31-entry-first-screen-delight/2026-12-31-red-blue-adversarial-review.md) 与交互原型 `ux/index.html`）。
- **核心问题**：
  1. **草稿态吞入口且误导用户**：浏览器 `localStorage` 恢复空白会话旧草稿（或用户输入任意草稿）后，`QuickstartDock` 隐藏全部入口卡并无条件弹出武断的「还没写文档也没关系……」，缺少显式「清空草稿」逃生舱。
  2. **首屏存在内部概念腔、重复提示与垂直臃肿**：现状同时存在多余的 `bsim-v7-head`（「商业推演幕僚接待台」）、底部重复解释单份拖入的 `.bsim-intake-formats`、晦涩的「探索型 BP 活体示范 / 透明因果算账」，以及引导页中略显浮躁的「普通 AI 怎么糊弄你」；同时缺少成文的平等语气尊严条款。
  3. **点「从商业设想开始」未聚焦输入框**，且熟手待办案件数未在右上角已有入口温和呈现。
  4. **开发态空间名裸露**：`BSIM_WORKSPACE` 指向 `default-bsim-workspace`（`source === 'env'`）时，`bootstrapDefaultWorkspace` 跳过 `applyDefaultWorkspaceTitle`，导致首屏左上角裸露 `default-bsim-workspace`。
- **期望结果（UX v11-Final 红蓝终审定案）**：
  1. 严守 `cockpit-copy.md` Rule 6（副标题仅此一次预览路径、无第二条 roadmap）与 `BUG-1202`（空白态零 `setDraft` 预填），在 `cockpit-copy.md` 补 1 条精炼的平等尊严语气规则，全面清理内部黑话与轻佻措辞（中英双语同步）。
  2. 瘦身空白首屏 3 张互斥起步卡（删除 `bsim-v7-head` 标题行与底部重复 `.bsim-intake-formats` 行，每卡严格 1 标题 + 1 极短商业白话说明，无行业 pill 嵌套与 meta 行），1280×800 与 390×820 均显著更紧凑；点击卡 2 切换具体示例 `placeholder` 并自动聚焦输入框（零 `setDraft`）。
  3. 草稿态（`hasDraft && !hasDoc`）改为中性 1 句预期提示 + 唯一显式 **`清空草稿`** 按钮（调用 `inputActions.setDraft('')` + `persistDraft?.()`，与左下角自动恢复的 `资料文件夹` 及右上角 `原理与案例 ↗` 零重复）。
  4. 右上角 `HeroOptionsEntry` 复用既有 `useCases` 与 `rowNeedsHuman`，有待处理案件时以 0px 额外高度呈现 `历史案件 ({count} · {pending} 待处理) ↗`（EN: `Cases ({count} · {pending} needs you) ↗`）。
  5. `bootstrapDefaultWorkspace` 对显式 `BSIM_WORKSPACE` 指向默认叶名（`default-bsim-workspace`）的托管工作区同样执行 `applyDefaultWorkspaceTitle(..., 'BizSim')`（保持既有重名守卫、自定义目录名不变与 warn 降级）。

## 当前情况

- 红蓝对抗已完成并由用户拍板按 **UX v11-Final** 单 change 落地。
- 当前活跃 change 为空，无并行冲突。

## 未决问题

- 无。4 项设计抉择均已通过隔离红蓝对抗收敛并获用户确认。

## 下一步

- 通过 `pnpm openspec:new entry-first-screen-polish --issue 2026-12-31-entry-first-screen-polish` 创建单个 `contract` change，修改代码、双语字典、文档与契约测试，执行独立双轴 review、`verify:closeout` 与原子归档。

## 方案与取舍

- **已排查禁区（`openspec/rejected/cockpit.md` + `platform.md`）**：
  - `R-038`：保持 DSH 原生 composer 与轻量 `conversation.input.dock`，不接管 `conversation.composer` 或造影子弹窗。
  - `R-039`：保持单一会话立项入口，不新增创建表单。
  - `R-042`：全部中英双语入字典、零字面量、零 `#hex`，不引入假 DOM 点击。
  - `R-059`：不污染 `~/.dsh` 或覆盖用户自定义工作区名；`applyDefaultWorkspaceTitle` 仅命中默认托管叶名且带重名守卫。
  - `openspec/triggers.md`：未触发任何 `T-NNN`（不引入新顶层引擎、不改变非 BP 准入策略）。
- **红蓝对抗明确砍掉项（不落地）**：1 行 4 步可信机制条（违背 Rule 6）、卡 2 框外 4 要素构思便签（导致 1280×800 顶裁且与 `placeholder.idea` 重叠）、卡 3 内嵌行业 pill 按钮（破坏整卡点击且制造行业窄化错觉）、卡片底部 meta 小字、熟手自动折叠机（违背 `workspace-ui` `zero or more cases` 契约且引发 CLS 闪跳）、草稿条重复的「导入资料 / 先看案例」按钮。

## OpenSpec 落点

- capability: `cockpit/workspace-ui`, `platform/host-boundary`
- 入口: DSH Web 空白 Lead 会话首屏（`BizSimHeroMark` / `HeroOptionsEntry` / `QuickstartDock` / `ComposerPlaceholder` / `GuidePage`）及宿主启动工作区引导（`bootstrapDefaultWorkspace`）
- 看到: 空白首屏以单次副标题立住可信度，瘦身 3 张互斥起步卡无冗余标题与重复底部提示；点卡 2 切示例 placeholder 并聚焦输入框（零 `setDraft`）；草稿态展示中性提示与唯一「清空草稿」按钮（点后立即清空并持久化，恢复 3 卡）；右上角 `历史案件` 轻量附带待处理计数；`BSIM_WORKSPACE` 指向 `default-bsim-workspace` 时工作区标题友好化为 `BizSim`
- 反例: 出现 `小老板`/`幕僚接待台`/`活体示范`/`普通 AI 怎么糊弄你`；空白态渲染 `.bsim-v7-head` 或 `.bsim-intake-formats`；草稿态仍显示武断「还没写文档也没关系」或缺少「清空草稿」按钮；点击卡 2 触发 `setDraft`；`BSIM_WORKSPACE=.../default-bsim-workspace` 仍裸露目录名未调 `setTitle('BizSim')`
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`tests/lib/host/host-default-workspace.spec.ts`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不新增 4 步 Trust Strip 或构思便签卡片；不对有历史案件用户自动折叠 3 卡；不在草稿条添加重复文件夹/案例按钮；不给自定义名称的用户工作区强制改名 `BizSim`

## Change map

- change_count: 1
- changes: entry-first-screen-polish
- why_this_many: 一次连贯的入口首屏 UX v11-Final 打磨（含中英字典/UI 瘦身/草稿脱困/待办计数与开发态默认工作区标题修补），同属一次 `contract` 交付与验收面，无需拆分为多个 change
- not_split_because: `platform/host-boundary` 仅涉及 `bootstrapDefaultWorkspace` 对默认叶名补齐 `applyDefaultWorkspaceTitle` 几行同源收尾，与首屏左上角去工程名裸露属于同一首屏体验验收单元，同为 `contract` 级审批
- landing_order: 1. entry-first-screen-polish

## 验收标准

- **AC1（语气与尊严宪章 + 字典净化）**：`docs/architecture/cockpit-copy.md` 补充平等尊重语气规则；`dictionaries-{zh,en}-intake.ts` 更新 Hero 副标题、三卡、引导页对比标题与草稿提示，彻底清除「幕僚接待台 / 活体示范 / 探索型 BP / 透明因果算账 / 糊弄」，双语键集严格一致、零 CJK 泄漏。
- **AC2（瘦身 3 卡 + 零多余行）**：空白 Lead 首屏渲染瘦身 3 张互斥起步卡（1 标题 + 1 极短说明），不再渲染 `.bsim-v7-head` 与重复的 `.bsim-intake-formats`，不添加第二条 roadmap 行（严守 `cockpit-copy.md` Rule 6）。
- **AC3（卡 2 构思引导 + 自动聚焦）**：点击第 2 张卡切换会话 `placeholder` 至具体商业设想示例并尝试聚焦同级输入框，严守 `BUG-1202` 零 `setDraft` / 零 `submit`，同时保持 `aria-pressed` 与 4-guard 隔离。
- **AC4（草稿态脱困与零控件重复）**：`hasDraft && !hasDoc`（排除恢复历史案件的 `RESUME_CASE_DRAFT_RE` 草稿）显示中性 1 句预期提示与唯一「清空草稿」按钮（点击调用 `setDraft('')` 并调用 `persistDraft?.()`），不渲染重复的文件夹/案例按钮；点击「清空草稿」后恢复空白 3 卡。
- **AC5（右上角 0px 待办计数）**：`HeroOptionsEntry` 复用 `rowNeedsHuman` 统计待处理案件数，当 `needsYouCount > 0` 时在现有 `历史案件` 按钮上展示双语待办计数（`历史案件 ({count} · {pending} 待处理) ↗` / `Cases ({count} · {pending} needs you) ↗`），无待办时保持原紧凑格式。
- **AC6（开发态默认空间友好标题）**：`bootstrapDefaultWorkspace` 在 `BSIM_WORKSPACE` 指向默认托管叶名（`default-bsim-workspace`）的冷启动与已有历史注册路径上均调用 `applyDefaultWorkspaceTitle` 设置 UI 标题 `'BizSim'`，保持重名守卫、自定义目录名原样保留与 `setTitle` 异常 warn 降级。

## 落地关联

- change: `entry-first-screen-polish` (archived 2026-12-31)
