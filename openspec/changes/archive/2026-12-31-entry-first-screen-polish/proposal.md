# Proposal: entry-first-screen-polish

## Why

2026-12-31 运行态截图暴露出首屏入口的组合痛点：浏览器 `localStorage` 恢复空白会话旧草稿后，`QuickstartDock` 因 `!hasDraft` 隐藏全部 3 张起步卡并无条件弹出武断的「还没写文档也没关系……」，且没有一键清空草稿的出口；同时首屏残留「商业推演幕僚接待台」「探索型 BP 活体示范」「透明因果算账」「普通 AI 怎么糊弄你」等内部概念腔与浮躁对比语、重复的单份拖入提示行（`.bsim-intake-formats`）、点击卡 2 未聚焦输入框、右上角未提示待处理案件数，以及开发态 `BSIM_WORKSPACE` 指向 `default-bsim-workspace` 时漏调 `setTitle('BizSim')` 导致左上角裸露工程目录名。经隔离红蓝对抗（[2026-12-31-red-blue-adversarial-review.md](../../../_backlog/research/2026-12-31-entry-first-screen-delight/2026-12-31-red-blue-adversarial-review.md)），收敛出 **UX v11-Final** 极简尊严定案。

## 可观察断言

- 入口: DSH Web 空白 Lead 会话首屏（`BizSimHeroMark` / `HeroOptionsEntry` / `QuickstartDock` / `ComposerPlaceholder` / `GuidePage`）与宿主工作区引导（`bootstrapDefaultWorkspace`）
- 看到: 首屏副标题单次立住可信度，空白态呈现瘦身 3 卡（无 `.bsim-v7-head` 与重复 `.bsim-intake-formats`），点卡 2 切示例 placeholder 并聚焦输入框（零 `setDraft`），草稿态呈现中性 1 句与唯一「清空草稿」按钮，右上角 `历史案件` 轻量附带待处理计数，且 `BSIM_WORKSPACE` 指向 `default-bsim-workspace` 时工作区标题友好化为 `BizSim`
- 反例: 若回退草稿态为无清空按钮或恢复 `.bsim-v7-head`/`.bsim-intake-formats`/旧内部术语，或回退 `source === 'env'` 默认叶名跳过 `applyDefaultWorkspaceTitle`，对应契约测试与宿主单测立即变红

## What Changes

- **语气尊严与双语文案净化**：在 `docs/architecture/cockpit-copy.md` 补充平等尊重决策者的语气准则；更新 `dictionaries-{zh,en}-intake.ts` 的 Hero 副标题、3 卡文案、引导页对比标题与草稿提示，清除「幕僚接待台 / 活体示范 / 探索型 BP / 透明因果算账 / 糊弄」，严守 `cockpit-copy.md` Rule 6（副标题单次预览、零第二条 roadmap）。
- **空白首屏瘦身 + 卡 2 自动聚焦**：移除 `QuickstartDock` 顶部 `.bsim-v7-head` 标题行与底部重复的 `.bsim-intake-formats` 提示行，保留瘦身 3 张互斥起步卡（1 标题 + 1 短句）；点击卡 2 切换具体商业示例 `placeholder` 并自动聚焦输入框（严守 `BUG-1202` 零 `setDraft` / 零 `submit`）。
- **草稿态逃生舱（零控件重复）**：`hasDraft && !hasDoc`（排除恢复历史案件的 `RESUME_CASE_DRAFT_RE`）改为中性 1 句预期提示 + 唯一「清空草稿」按钮（显式调用 `inputActions.setDraft('')` 与 `persistDraft?.()`），与左下角自动恢复的 `资料文件夹` 及右上角 `原理与案例 ↗` 零重复。
- **右上角 0px 待办计数**：`HeroOptionsEntry` 复用 `rowNeedsHuman` 统计待处理案件数，当 `needsYouCount > 0` 时展示 `历史案件 ({count} · {pending} 待处理) ↗` / `Cases ({count} · {pending} needs you) ↗`。
- **开发态默认工作区友好标题**：`bootstrapDefaultWorkspace` 在 `source === 'env'` 且目录叶名等于配置的默认托管叶名（默认 `default-bsim-workspace`）时同样执行 `applyDefaultWorkspaceTitle(..., 'BizSim')`（保留既有重名守卫、自定义目录名原样保留与 warn 降级）。
- 明确不做：不修改 `vendor/dsh/`；不新增 4 步 Trust Strip 或构思便签卡片；不在卡 3 嵌套行业 pill 按钮；不对有历史案件用户自动折叠 3 卡；不在草稿条添加重复文件夹/案例按钮；不对自定义名称的用户目录强制改名 `BizSim`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: 补充平等商业语气边界、瘦身空白 Lead 三卡入口（移除 `.bsim-v7-head` 与 `.bsim-intake-formats`）、卡 2 自动聚焦、草稿态中性预期提示 + 唯一「清空草稿」按钮，以及 `HeroOptionsEntry` 待处理案件计数。
- `platform/host-boundary`: 扩展默认托管工作区 `setTitle('BizSim')` 覆盖到 `BSIM_WORKSPACE` 指向默认托管叶名（`source === 'env'`）的启动与已注册对账路径（保留重名守卫与自定义目录名保护）。

## Impact

- Owner files: `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/host/default-workspace.ts`, `docs/architecture/cockpit-copy.md`
- Compatibility: 纯向后兼容客户端入口交互与宿主工作区标题优化；无 schema/协议/文件格式变更；`InputActions.persistDraft` 为可选调用，兼容不提供该方法的 mock/宿主环境。
- Acceptance: `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/lib/host/host-default-workspace.spec.ts`, `pnpm test:page`, `pnpm verify:closeout`

## Decomposition

- source_issue: `2026-12-31-entry-first-screen-polish`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 同一首屏入口 UX v11-Final 交付单元（文案尊严净化 + 瘦身 3 卡 + 草稿脱困 + 待办计数 + 开发态默认工作区友好标题），共享同一验收面与 `contract` 审批等级
- not_split_because: `default-workspace.ts` 仅增补数行同源 `applyDefaultWorkspaceTitle` 覆盖分支，是消除首屏左上角 `default-bsim-workspace` 裸串的必要拼图，拆分只会引入冗余门禁往返
- landing_order: 1. entry-first-screen-polish

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/intake/quickstart.tsx` + `packages/bizsim-pack/src/host/default-workspace.ts`
- seam: ui
- bounded question: 如何在严守 `vendor/dsh` 只读、`cockpit-copy.md` Rule 6 与 `BUG-1202` 零预填下，完成首屏入口瘦身、语气尊严净化、草稿脱困、待办轻提示与默认托管空间友好标题
- adjacent contracts: `cockpit/workspace-ui`、`platform/host-boundary`、`docs/architecture/cockpit-copy.md`
- evidence seam: client contract specs (`vitest --project client`) + whole-client integration + `dom-replay` (`test:page`) + `host-default-workspace.spec.ts`
- not in scope: `vendor/dsh` 源码变更、4 步 Trust Strip、构思参考便签卡片、熟手折叠状态机、卡 3 行业 pill 嵌套按钮
- triggered policies: `exploratory-bp-simulation.md`, `zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/intake/quickstart.tsx` + `packages/bizsim-pack/src/host/default-workspace.ts`
- discovery entry: DSH Web blank Lead session Hero & `bootstrapDefaultWorkspace`
- earliest capture layer: `.spec.ts` + `test:client:whole` + `test:page`
