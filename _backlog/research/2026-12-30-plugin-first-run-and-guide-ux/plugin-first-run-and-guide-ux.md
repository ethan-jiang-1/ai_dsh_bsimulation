---
topic: plugin-first-run-and-guide-ux
intent: 把 2026-12-30 用户对插件启动默认值（工作区、模型）与「推演原理与示例」页的反馈落成可核对的证据与改版方向，先定问题再决定是否立 issue/change。
---

# 首次启动默认值与 GuidePage 交互诊断

> 来源：用户 2026-12-30 的三条反馈（附截图：GuidePage 首屏）。
> 范围：只讨论「用户看到的默认值」和 GuidePage 的操作主线；不改已归档的 Option B 三个 change。

## 反馈原文（要点）

1. 这个插件启动后还要选择工作目录吗？如果是，别选择——选缺省的，进去后如果需要选再说。
2. 启动新插件后模型看不到；应该利用 DSH 本身的默认模型（一般是 DeepSeek），继承用户用的默认值（可能和我的环境不一样）。
3. 附图这页的交互很难、对人完全不友好，让人不知所措。

## 已核对的事实

### 工作区

- `packages/bizsim-pack/cordis.patch.yml` 只带 `bizsim-hitl-answerer.defaultWorkspace.directoryName = default-bsim-workspace`，不强制打开任何路径。
- 宿主 `bootstrapDefaultWorkspace` 只在该 DSH home **没有任何 workspace 或 session 历史**时自动注册默认 `default-bsim-workspace`（`packages/bizsim-pack/src/host/default-workspace.ts`）。已有历史时按 R-009 不劫持对方的工作区；客户端 `resolveTargetWorkspace` 优先当前会话 cwd，其次 `items[0]`。
- 开发 home（`runtime/harness-home/storages/workspace.json`）里 `defaultWorkspaceId` 仍是 `default-bsim-workspace`，但 `workspaceIds` 里新增了 T-034 专用工作区 `t034-live-traj` 且最后更新；附件截图的侧栏最上方因此出现了它。它是上一轮实盘探针用 `--workspace` 建的，不是首次安装的产品行为。
- `bsim start` 在没有显式 `--workspace` / `BSIM_WORKSPACE` / setup 记录时仍会启动（不设 `BSIM_WORKSPACE`），页面使用现有工作区；不存在「命令行必须先选目录」的强制步骤。

**待确认**：用户说的「还要选择工作目录」如果指改版后在真实空 home 上仍出现的项目目录选择页，需要另取一次截图/复现（本轮未复现到强制 picker）。

### 模型

- `packages/bizsim-pack/cordis.patch.yml` 没有 `agent-default-model` 行；pack 不设定模型/provider。
- DSH 自带 base bundle 的 `agent-default-model` 默认是 `deepseek-official/deepseek-flash`（`vendor/dsh/packages/bundle/base/cordis.patch.yml:90-94`）。
- 本仓开发 home 的 `runtime/harness-home/profiles/bizsim/cordis.patch.yml:5-9` 额外写了 `agent-default-model`（`deepseek-official` / `deepseek-flash` / `reasoningEffort: high`）；这是上一轮为实盘探针做的**本地覆盖，不在发布包里**。它会让「新插件」沿用本机的 provider/model 选择，从而在不同环境里可能显示不出来或和用户默认不同。
- 处理：从该 runtime profile patch 删除这段覆盖，重新启动后让 DSH 自身默认接管。产品发布路径不新增任何模型行。

### GuidePage（附图那页）的结构问题

当前 `packages/bizsim-pack/src/client/intake/guide.tsx` 的入口页从上到下同时有：

1. 标题 + 副标题 + 主按钮「先看推演成品示例」；
2. 「透明因果推演三步图解」SVG（画了滑杆、复选、柱状图，但只是静态 SVG）+ 3 张说明卡；
3. 3 个行业示范 tab + spotlight 卡 + 「打开『…』活体示范 →」按钮；
4. 「推演原理与示例」4 个 tab（**默认停在 ② 透明算账**，不是 ①）+ 3 张卡；
5. 「3 招把引擎用出最大威力」3 张卡；
6. 「为什么结论敢拿来做决策参考？（4 条硬约束）」4 张卡；
7. 3 条边界说明；
8. 点进示范后是整套 read-only Decision Desk dossier + WhatIfCausalLab，顶部还保留同一套「返回」与 guide 文案。

具体问题：

- **没有唯一主线**：一屏同时出现 3 个编号体系（3 步图解、4 步 tab、3 招/4 条硬约束）。①/②/③ 分别给不同东西，且默认选中的是第 ② 步，用户会怀疑自己漏了第一步。
- **同一目标有 4 个入口**：右上主按钮、行业 tab、spotlight 按钮、示范卡本身的点击；有的 tab 只切换选中态、还要再点另一个按钮；在 preview 模式下点同名 tab 却会直接换示范（同一个控件语义随模式变化）。
- **假的可操作控件**：因果图解里的滑杆/勾选/柱状图像可拖动，实际上是静态图；真操作在下面的卡片里，容易被误以为坏了。
- **没有回到自己的 BP 的主出口**：进入 guide 后主会话/输入框被页面替换，顶部只有一个「← 返回」；对第一次来的人，最该回答的是「我现在要不要用我自己的 BP 做什么」，而不是先读三套说明。
- **文字密度与层级过重**：每块都有边框和三列卡，真的重要的一句话反而是副标题里的长句；「活体示范」「14 道门禁」「透明中文算式链」对第一次看的人都是抽象词。
- **示范预览太重**：切进示范即渲染完整 dossier（多面板、多级 tab），没有任何「先看哪」的引导，用户更不知所措。

## 可走的方向（待选）

### 方向 A（推荐）：一屏一条主线 —— 「看三步 → 挑一个例子 → 试着拖一下 → 回自己的 BP」

- 入口页只保留：一句标题 + 一段两行说明 + 两个明确动作：
  - **主按钮**：「用一个例子试一次」→ 直接打开默认示范（或下方选一个行业）；
  - **次按钮**：「返回，用我的 BP 开始」→ `guide.back()` 回原会话。
- 只保留一套 **3 步**（① 输入关键假设 ② 程序算账 + 红队 ③ 你拍板）+ 主按钮；删掉重复的「4 步 tab」「4 条硬约束」「3 条边界」主屏卡，把「为什么可信 / 边界」收进页底一个折叠的 `<details>`（或次级链接）。
- 3 个示范从「切换 tab + 另一个 CTA」改为 3 张**整卡可点**的例子卡（标题 + 一句业务问题 + 明确的「打开示范」按钮），点任一卡直接进对应示范预览；不要出现「选中了但没打开」的中间态。
- 示范 preview 页顶部只留：一行「只读示例 · 不改你的数据」+「← 返回示例列表」+「返回我的对话」。删除预览页上的其他说明区；若要换行业，在 preview 顶部提供同一组 3 个直接切换的入口（点了就换，不再进 guide）。
- 示例预览增加一条 1 行的阅读引导（如「先拖左边的月交付台数 → 看现金谷底变化」），可点「跳过」；不增新的 tab。
- 所有编号只保留一套；间距、对比度沿用 `--dsw-*` token。

### 方向 B：单步走读（Wizard）

一次只显示一步，有「下一步 / 上一步 / 完成」。适合教学，但会把「看示范」变成多一步点击；对急躁用户不一定更快。可作为 A 中三步文案的渐进披露形态，不建议独立导航。

### 方向 C：保留全部现有信息，只加「开始」按钮 / 锚点导航

改动最小，但没有解决一个屏幕多个编号与多个目标竞争，不推荐。

## 下一步建议

1. 先落实 runtime 的模型覆盖清理（已做，属于开发环境）；确认 `bsim start` 无 workspace 时在全新 home 上的表现。
2. 把方向 A 作为新 issue（先写 `## OpenSpec 落点` + `## Change map`），一个 OpenSpec change 里同时改 `guide.tsx`、`surface.css`、`dictionaries-{zh,en}` 和相关测试/spec；这是一次 UI 行为变更，不改 state/gate/run 协议。
3. 对「首次启动是否还需要手动选目录」在真实空 home 上补一次可复现的截图；若确实复现，按 issue 的第二个验收标准一起改。

## 原型 v1（2026-12-30）

- 文件：[ux/index.html](ux/index.html)（配 [ux/prototype.css](ux/prototype.css)、[ux/prototype.js](ux/prototype.js)）；浏览器直接打开，无需服务器。
- 包含三态：入口页 → 示例预览（3 个行业、情景切换、拖动示意杠杆、起步提示）→ 回对话占位屏。
- 原型工具条提供「重置」与「交互说明 & 敲打点」抽屉；抽屉里写了状态与返回图、相对旧版删改项、5 个请用户敲打的问题和原型边界。
- 已用 Playwright 在本机检查：三个示范一次点击直开、样本切换、杠杆/情景重算、关闭起步提示、Esc 分层返回（抽屉 → 预览 → 入口 → 对话）、重置与 1440/1280/920/390 宽度下无横向溢出，控制台无错误；`pnpm openspec:check` PASS。
- 已知取舍（等敲打）：① 主按钮「看一个现成例子」+ 3 张行业卡是否算两个入口；②「红队」「BP」是否还是术语负担；③「为什么可信 / 保证不了什么？」折叠是否会被忽视；④ 预览页的具体交互与数值只是外壳示意，真正实现会复用现有决策台。
